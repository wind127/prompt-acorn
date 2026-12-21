// Launch using python scripts/hotkey.py. Use only the isolated profile from the wrapper.
const { app, BrowserWindow, globalShortcut, dialog } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { setTimeout: wait } = require('node:timers/promises')
const root = path.resolve(__dirname, '..')
const home = process.env.PROMPTACORN_HOME
if (!home || path.dirname(home) !== path.join(root, 'work') || !path.basename(home).startsWith('hotkey-')) {
  throw new Error('Run python scripts/hotkey.py')
}

const observations = []
let finished = false
function finish(summary) {
  if (finished) return
  finished = true
  fs.writeFileSync(path.join(home, 'samples.json'), JSON.stringify(observations, null, 2))
  fs.writeFileSync(path.join(home, 'summary.json'), JSON.stringify(summary, null, 2))
  app.quit()
}
function failed(error) { finish({ passed: false, error: error.stack || String(error) }) }
dialog.showErrorBox = (_title, message) => failed(new Error(message))
process.on('uncaughtException', failed)
process.on('unhandledRejection', failed)
setTimeout(() => failed(new Error('Timed out')), 105_000).unref()

// Capture the exact callback used by globalShortcut.register. Measure from its
// invocation; the OS keyboard driver and input dispatch delay are outside this test.
const shortcuts = new Map()
const register = globalShortcut.register.bind(globalShortcut)
globalShortcut.register = (accelerator, callback) => {
  const ok = register(accelerator, callback)
  if (ok) shortcuts.set(accelerator, callback)
  return ok
}

async function until(check, description) {
  const start = performance.now()
  while (!await check()) {
    if (performance.now() - start > 4000) throw new Error(description)
    await wait(4)
  }
}
function percentile(values, p) {
  return Number(values.toSorted((a,b) => a-b)[Math.ceil(values.length * p) - 1].toFixed(2))
}
async function run() {
  await until(() => BrowserWindow.getAllWindows().some(w => w.isVisible()), 'Library did not appear')
  const windows = BrowserWindow.getAllWindows()
  const main = windows.find(w => /index\.html$/.test(w.webContents.getURL()))
  const quick = windows.find(w => w.webContents.getURL().endsWith('?quick=1'))
  const inMain = source => main.webContents.executeJavaScript(source)
  const inQuick = source => quick.webContents.executeJavaScript(source)
  const settings = await inMain('acorn.settings()')
  assert.equal(settings.shortcutActive, true)
  const open = shortcuts.get(settings.shortcut)
  assert.equal(typeof open, 'function')
  assert.equal(globalShortcut.isRegistered(settings.shortcut), true)
  // Exercise the actual registration error branch and ensure the prior binding survives.
  const reserved = 'Ctrl+Alt+F7'
  assert.equal(register(reserved, () => {}), true)
  await assert.rejects(inMain('acorn.configure({shortcut:"Ctrl+Alt+F7"})'))
  globalShortcut.unregister(reserved)
  assert.equal((await inMain('acorn.settings()')).shortcut, settings.shortcut)
  assert.equal(globalShortcut.isRegistered(settings.shortcut), true)
  await until(() => inQuick('!!document.querySelector("textarea")'), 'Missing capture textarea')
  const scratch = new BrowserWindow({ title: 'Synthetic source', width: 720, height: 450 })
  await scratch.loadURL('data:text/html,<textarea autofocus>Fixture</textarea>')
  scratch.show()
  scratch.focus()
  await until(() => scratch.isFocused(), 'Source did not focus')
  for (let n = 0; n < 100; n++) {
    const text = 'Test ' + n + ' / 把会议记录变成待办，别猜负责人。'
    const start = performance.now()
    open()
    await until(() => quick.isVisible() && quick.isFocused() &&
      inQuick('document.activeElement?.tagName === "TEXTAREA" && !document.activeElement.readOnly'), 'Capture did not focus')
    const ready = performance.now()
    await quick.webContents.insertText(text)
    quick.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter', modifiers: ['control'] })
    quick.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter', modifiers: ['control'] })
    await until(() => !quick.isVisible() && scratch.isFocused(), 'Save and return failed at capture ' + n)
    const elapsed = performance.now() - start
    const [entry] = await inMain('acorn.list()')
    assert.equal(entry.original, text)
    observations.push({ toInput: ready - start, roundTrip: elapsed })
  }
  assert.equal((await inMain('acorn.list()')).length, observations.length)
  open()
  await until(() => quick.isFocused(), 'Lost focus on final invocation')
  await quick.webContents.insertText('中文')
  await inQuick('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",ctrlKey:true,isComposing:true,bubbles:true}))')
  await wait(125)
  assert(quick.isVisible(), 'Composition erroneously committed')
  quick.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
  await until(() => !quick.isVisible() && scratch.isFocused(), 'Escape did not return to source')
  assert.equal((await inMain('acorn.list()')).length, observations.length)
  const input = observations.map(x => x.toInput)
  const roundTrip = observations.map(x => x.roundTrip)
  finish({
    passed: percentile(input, .95) <= 300 && Math.max(...roundTrip) <= 5000,
    system: require('node:os').release(), cpu: require('node:os').cpus()[0].model,
    electron: process.versions.electron, samples: observations.length, shortcut: settings.shortcut,
    p50InputMs: percentile(input, .5), p95InputMs: percentile(input, .95), maxInputMs: percentile(input, 1),
    p95SaveAndReturnMs: percentile(roundTrip, .95), maxSaveAndReturnMs: percentile(roundTrip, 1),
    compositionAndEsc: true, shortcutConflict: true, externalProcess: false
  })
}
app.getAppPath = () => root
require('../dist/main.js')
app.whenReady().then(run).catch(failed)
