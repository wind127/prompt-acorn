import {
  app, BrowserWindow, clipboard, dialog, globalShortcut, ipcMain, Menu, nativeImage,
  protocol, safeStorage, screen, session, Tray, type WebContents
} from 'electron'
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { ask, listModels, type AIRequest } from './ai'
import { rememberFocus } from './focus'
import { Library } from './library'
import { Preferences, writeAtomic, type Vault } from './settings'
import { appTitle, startupLanguage } from './language'

const name = 'PromptAcorn'
app.setName(name)
app.setAppUserModelId('io.github.wind127.PromptAcorn')
const home = process.env.PROMPTACORN_HOME
  ? resolve(process.env.PROMPTACORN_HOME)
  : join(app.getPath('appData'), name)
function prepareHome() {
  try {
    mkdirSync(home, { recursive: true, mode: 0o700 })
    app.setPath('userData', home)
    app.setPath('sessionData', home)
    return true
  } catch {
    return false
  }
}
const base = 'acorn://app/index.html'
const quickUrl = base + '?quick=1'
const icon = join(app.getAppPath(), 'assets', 'icon.png')
protocol.registerSchemesAsPrivileged([
  { scheme: 'acorn', privileges: { standard: true, secure: true } }
])

/** Only serve built UI assets, even when the renderer asks for another path. */
function installProtocol() {
  const mime: Record<string, string> = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff',
    '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg'
  }
  const policy = [
    "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:", "font-src 'self' data:", "base-uri 'none'", "form-action 'none'",
    "frame-ancestors 'none'"
  ].join('; ')
  protocol.handle('acorn', request => {
    try {
      const url = new URL(request.url)
      const path = decodeURIComponent(url.pathname).slice(1)
      const type = mime[extname(path)]
      if (url.host === 'app' && request.method === 'GET' && type &&
          path.split('/').every(piece => /^[\w@.-]+$/.test(piece) && !piece.startsWith('.'))) {
        return new Response(new Uint8Array(readFileSync(join(__dirname, 'ui', path))), {
          headers: { 'Content-Type': type, 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff' }
        })
      }
    } catch { /* Invalid or missing asset. */ }
    return new Response(null, { status: 404 })
  })
  const browser = session.defaultSession
  browser.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  browser.setPermissionCheckHandler(() => false)
  browser.on('will-download', event => event.preventDefault())
}

async function encryptionAvailable() {
  if (!await safeStorage.isAsyncEncryptionAvailable() ||
      (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) {
    throw new Error('OS keyring unavailable')
  }
}
const vault: Vault = {
  async seal(value) {
    await encryptionAvailable()
    return (await safeStorage.encryptStringAsync(value)).toString('base64')
  },
  async open(value) {
    await encryptionAvailable()
    return (await safeStorage.decryptStringAsync(Buffer.from(value, 'base64'))).result
  }
}

let main: BrowserWindow
let quick: BrowserWindow
let tray: Tray | undefined
let library: Library
let prefs: Preferences
let quitting = false
let returnFocus: (() => void) | undefined
let quickReady: Promise<void>
const requests = new Set<AbortController>()
let modelLookup: AbortController | undefined

function windowFor(capture: boolean) {
  const win = new BrowserWindow({
    ...(capture ? {
      width: 600, height: 300, frame: false, resizable: false,
      alwaysOnTop: true, skipTaskbar: true
    } : {
      width: 1320, height: 840, minWidth: 960, minHeight: 650
    }),
    title: appTitle(prefs.lang), icon, show: false, backgroundColor: '#fbfaf5',
    webPreferences: {
      preload: join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true,
      nodeIntegration: false, webSecurity: true, webviewTag: false, spellcheck: false
    }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.webContents.on('will-attach-webview', event => event.preventDefault())
  win.on('close', event => {
    if (quitting) return
    event.preventDefault()
    if (capture) hideQuick()
    else if (tray) win.hide()
    else app.quit()
  })
  return win
}

function openMain() {
  if (main.isMinimized()) main.restore()
  main.show()
  main.focus()
}

function hideQuick() {
  if (!quick.isVisible()) return
  // Transfer focus before hiding. Windows may refuse foreground changes once
  // the application no longer owns the foreground window.
  if (quick.isFocused()) returnFocus?.()
  returnFocus = undefined
  quick.hide()
}

async function showQuick() {
  await quickReady
  if (quitting || quick.isFocused()) return
  returnFocus = rememberFocus(BrowserWindow.getFocusedWindow())
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const [w, h] = quick.getSize()
  quick.setPosition(
    Math.round(workArea.x + (workArea.width - w) / 2),
    Math.round(workArea.y + (workArea.height - h) / 3)
  )
  quick.show()
  quick.focus()
  quick.webContents.send('acorn:quick')
}

function bind(key: string) {
  try {
    return globalShortcut.register(key, () => { void showQuick() })
  } catch {
    return false
  }
}

function trayMenu() {
  if (!tray) return
  const zh = prefs.lang === 'zh'
  tray.setToolTip(appTitle(prefs.lang))
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: zh ? '打开橡果签' : 'Open PromptAcorn', click: openMain },
    { label: zh ? '快速记录' : 'Quick capture', click: () => { void showQuick() } },
    { type: 'separator' },
    { label: zh ? '退出' : 'Quit', click: () => app.quit() }
  ]))
}

async function exportBackup(format: 'md' | 'json') {
  if (format !== 'md' && format !== 'json') throw new Error('Invalid format')
  const { canceled, filePath } = await dialog.showSaveDialog(main, {
    title: prefs.lang === 'zh' ? '导出提示词库' : 'Export prompt library',
    defaultPath: join(app.getPath('documents'), name + '-' + new Date().toISOString().slice(0, 10) + '.' + format),
    filters: [{ name: format === 'md' ? 'Markdown' : 'JSON', extensions: [format] }]
  })
  if (canceled || !filePath) return false
  if (extname(filePath).toLowerCase() !== '.' + format ||
      resolve(filePath).toLowerCase() === prefsPath.toLowerCase()) {
    throw new Error((prefs.lang === 'zh' ? '请选择其他文件，扩展名为 ' : 'Choose another file ending in ') + '.' + format)
  }
  try {
    writeAtomic(filePath, format === 'md' ? library.markdown() : library.backup())
    return true
  } catch {
    throw new Error(prefs.lang === 'zh' ? '导出失败，请检查目录权限或空间。'
      : 'Cannot export. Check directory permissions and disk space.')
  }
}

async function importBackup() {
  const { canceled, filePaths } = await dialog.showOpenDialog(main, {
    title: prefs.lang === 'zh' ? '合并 JSON 备份' : 'Merge JSON backup',
    properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }]
  })
  if (canceled || !filePaths[0]) return null
  try {
    const info = statSync(filePaths[0])
    if (!info.isFile() || info.size > 256 * 1024 * 1024) throw new Error()
    return library.restore(readFileSync(filePaths[0], 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    throw new Error(prefs.lang === 'zh' ? '导入失败，请选择不超过 256 MB 的橡果签 JSON 备份。'
      : 'Cannot import. Select a valid PromptAcorn JSON backup up to 256 MB.')
  }
}

function cancelRequests() {
  modelLookup?.abort()
  for (const request of requests) request.abort()
  requests.clear()
}

async function lookupModels(endpoint: string, key?: string) {
  modelLookup?.abort()
  const controller = new AbortController()
  modelLookup = controller
  try {
    return await listModels(prefs.ai, endpoint, key, prefs.lang, controller.signal)
  } finally {
    if (modelLookup === controller) modelLookup = undefined
  }
}

async function askModel(request: AIRequest) {
  if (requests.size >= 2) throw new Error(prefs.lang === 'zh' ? '请等待当前对比完成。' : 'Wait for the current comparison.')
  const controller = new AbortController()
  requests.add(controller)
  try {
    return await ask(prefs.ai, request, controller.signal)
  } finally {
    requests.delete(controller)
  }
}

const prefsPath = join(home, 'preferences.json')

function installIPC() {
  function trusted(sender: WebContents) {
    return (sender === main.webContents && sender.getURL() === base) ||
      (sender === quick.webContents && sender.getURL() === quickUrl)
  }
  function settings() {
    return prefs.publicSettings(globalShortcut.isRegistered(prefs.shortcut))
  }
  ipcMain.handle('acorn:request', async (event, method, first, second) => {
    const sender = event.sender
    if (!trusted(sender) || sender.mainFrame !== event.senderFrame) return { ok: false, error: 'Blocked' }
    const fromQuick = sender === quick.webContents
    const refresh = () => (fromQuick ? main : quick).webContents.send('acorn:refresh')
    const done = (value: unknown = undefined) => ({ ok: true, value })
    try {
      switch (method) {
        case 'settings': return done(settings())
        case 'create': {
          const item = library.create(first)
          refresh()
          return done(item)
        }
        case 'hideQuick': return done(hideQuick())
      }
      if (fromQuick) return { ok: false, error: 'Use the library window.' }
      switch (method) {
        case 'showQuick': return done(await showQuick())
        case 'list': return done(library.list(first))
        case 'get': return done(library.get(first))
        case 'update': return done(library.update(first, second))
        case 'remove': return done(library.remove(first))
        case 'importBackup': return done(await importBackup())
        case 'exportBackup': return done(await exportBackup(first))
        case 'copy':
          if (typeof first !== 'string') throw new Error('Invalid text')
          return done(clipboard.writeText(first))
        case 'configure':
          await prefs.save(first, bind, key => globalShortcut.unregister(key))
          if (!globalShortcut.isRegistered(prefs.shortcut)) bind(prefs.shortcut)
          trayMenu()
          refresh()
          return done(settings())
        case 'listModels': return done(await lookupModels(first, second))
        case 'ask': return done(await askModel(first))
        case 'cancel': return done(cancelRequests())
        default: return { ok: false, error: 'Unknown operation' }
      }
    } catch (error) {
      // Return ordinary error text; throwing from a handler logs a stack trace in Electron.
      return { ok: false, error: error instanceof Error ? error.message : 'Failed' }
    }
  })
}

async function start() {
  installProtocol()
  Menu.setApplicationMenu(null)
  library = new Library(join(home, 'library.sqlite'))
  prefs = new Preferences(prefsPath, vault, startupLanguage(app.getLocale()))
  await prefs.load()
  main = windowFor(false)
  quick = windowFor(true)
  installIPC()
  main.webContents.on('render-process-gone', cancelRequests)
  const badge = nativeImage.createFromPath(icon)
  if (!badge.isEmpty()) {
    tray = new Tray(badge.resize({ width: 24, height: 24 }))
    tray.on('click', openMain)
    trayMenu()
  }
  bind(prefs.shortcut)
  const mainReady = main.loadURL(base)
  quickReady = quick.loadURL(quickUrl)
  await Promise.all([mainReady, quickReady])
  openMain()
}

function startupFailed() {
  const lang = prefs?.lang ?? startupLanguage(app.getLocale(), () => readFileSync(prefsPath, 'utf8'))
  dialog.showErrorBox(appTitle(lang), lang === 'zh'
    ? '无法打开橡果签。请检查程序文件和数据目录权限。'
    : 'Cannot open PromptAcorn. Check the installation and data directory permissions.')
  app.quit()
}

if (!prepareHome()) {
  // Electron exposes the system locale only after it is ready.
  app.whenReady().then(startupFailed)
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => { if (main) openMain() })
  app.on('activate', () => { if (main) openMain() })
  app.on('before-quit', () => { quitting = true })
  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
    cancelRequests()
    tray?.destroy()
    library?.close()
  })
  app.whenReady().then(start).catch(startupFailed)
}
