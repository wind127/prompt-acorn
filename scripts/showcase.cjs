/** Render both localized walkthroughs from capture-demo.cjs, without user profiles or live services. */
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { chromium } = require('playwright-core')
const { path: ffmpeg } = require('@ffmpeg-installer/ffmpeg')

const fps = 24
const gifFps = 8
// Capture name, seconds, chapter, English and Chinese captions.
const scenes = [
  ['01-home', 1.5, 1, 'Open Settings', '打开设置'],
  ['02-settings', 1.75, 1, 'Set the shortcut to Ctrl + Alt + K', '选择全局快捷键 Ctrl + Alt + K'],
  ['03-shortcut', 1.75, 1, 'Choose Ollama for local AI', '选择本地服务 Ollama'],
  ['04-service', 2.25, 1, 'Ollama’s address fills in automatically', '服务地址自动填好，点击「获取模型」'],
  ['05-models', 1.5, 1, 'Pick a model from the list', '从列表中选择模型'],
  ['06-selected', 2, 1, 'Save settings with qwen3:8b', '选好 qwen3:8b，保存设置'],
  ['07-saved', 1.25, 2, 'Open Quick capture with Ctrl + Alt + K', '按 Ctrl + Alt + K 打开随手记'],
  ['08-partial', 1.25, 2, 'Jot down a rough prompt', '先记下想法'],
  ['09-quick', 2, 2, 'Press Ctrl + Enter to save', '按 Ctrl + Enter 保存原话'],
  ['10-note', 1.5, 3, 'Refine it when you have time', '有空再打磨提示词'],
  ['11-lock', 2, 3, 'Lock “Don’t guess the owner.”', '锁定「别猜负责人」'],
  ['12-refine', 2.25, 3, 'Make the meeting notes a variable', '把会议记录设为变量，采用新版'],
  ['13-search', 1.75, 4, 'Search for your original words', '用原话「变成待办」找回来'],
  ['14-ready', 1.75, 4, 'Fill in next week’s notes', '填入下周的新记录'],
  ['15-copied', 1.5, 4, 'Your prompt is ready to paste', '已复制，可以粘贴使用'],
]
const base64 = (file) => fs.readFileSync(file).toString('base64')

// Runs in an empty, offline canvas. Each scene uses a real window capture at a fixed scale.
async function compose({ lang, frames, font, logo, version }) {
  document.fonts.add(
    await new FontFace('Nunito', 'url(data:font/woff2;base64,' + font + ')', { weight: '200 1000' }).load()
  )
  async function decode(data) {
    const img = new Image()
    img.src = data
    await img.decode()
    return img
  }
  const acorn = await decode('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logo))
  const canvas = document.createElement('canvas')
  canvas.width = 1344
  canvas.height = 960
  const c = canvas.getContext('2d', { alpha: false })
  const zh = lang === 'zh'
  const ink = '#123d34'
  const amber = '#ffb55b'
  const rect = (x, y, w, h, r) => {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
  }
  const label = (text, x, size, color, align = 'left') => {
    c.fillStyle = color
    c.textAlign = align
    c.textBaseline = 'middle'
    c.font = '800 ' + size + 'px Nunito, "Microsoft YaHei UI", sans-serif'
    c.fillText(text, x, 50)
    return c.measureText(text).width
  }
  for (const scene of frames) scene.image = await decode('data:image/png;base64,' + scene.png)
  const background = document.createElement('canvas')
  background.width = canvas.width
  background.height = canvas.height
  const snapshot = background.getContext('2d')
  const exportFrame = () => canvas.toDataURL().split(',')[1]
  let cursor
  window.layout = (index) => {
    const { image, title, chapter, box, name } = frames[index]
    const settings = chapter === 1 && name !== '01-home'
    const small = name === '08-partial' || name === '09-quick'
    const studio = name === '11-lock' || name === '12-refine'
    // Playwright reports the target in CSS pixels, independent of capture density.
    const scale = settings ? 1.73 : small ? 1.88 : studio ? 1.2 : 1
    const w = (small ? 600 : 1280) * scale
    const h = (small ? 300 : 810) * scale
    if (Math.abs(image.width / image.height - w / h) > 0.001) throw Error('Unexpected size for ' + name)
    const x = (canvas.width - w) / 2
    const y = 519 - h / 2
    c.fillStyle = ink
    c.fillRect(0, 0, canvas.width, canvas.height)
    c.drawImage(acorn, 30, 28, 43, 45)
    const brand = label(zh ? '橡果签' : 'PromptAcorn', 81, 30, '#f5fff7')
    label('v' + version, 96 + brand, 22, amber)
    label(title, 753, 34, '#ffffff', 'center')
    label('0' + chapter + ' / 04', 1308, 24, '#b6d7c4', 'right')
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i < chapter ? amber : '#396257'
      rect(32 + i * 322, 91, 314, 5, 3)
      c.fill()
    }
    c.save()
    if (small) rect(x, y, w, h, 22)
    else rect(32, 114, 1280, 810, 18)
    c.clip()
    c.imageSmoothingQuality = 'high'
    c.drawImage(image, x, y, w, h)
    c.restore()
    snapshot.drawImage(canvas, 0, 0)
    const project = (target) => ({
      left: x + target.x * scale,
      top: y + target.y * scale,
      width: target.width * scale,
      height: target.height * scale,
    })
    cursor = { ...project(box), focus: box.focus && project(box.focus) }
    return exportFrame()
  }
  const pointer = new Path2D('M0 0 L3 32 L11 24 L18 38 L25 34 L18 21 L30 21 Z')
  window.render = (name, travel, click) => {
    c.drawImage(background, 0, 0)
    const b = travel ? cursor : cursor.focus
    const ease = 1 - (1 - travel) ** 3
    c.save()
    c.globalAlpha = travel ? Math.min(1, ease * 2) : 1
    if (name === '07-saved') rect(b.left + 60, b.top + 9, b.width - 120, b.height - 18, 12)
    else rect(b.left - 4, b.top - 4, b.width + 8, b.height + 8, 14)
    c.strokeStyle = '#f39936'
    c.lineWidth = 4
    c.stroke()
    if (travel && name !== '15-copied' && name !== '07-saved') {
      const x = b.left + b.width - 18
      const y = b.top + b.height * 0.72
      c.translate(x + (1 - ease) * (x < 670 ? 112 : -112), y - (1 - ease) * 72)
      if (click > 0) {
        c.beginPath()
        c.arc(0, 0, 7 + click * 30, 0, 2 * Math.PI)
        c.strokeStyle = amber
        c.globalAlpha = 1 - click
        c.stroke()
        c.globalAlpha = 1
      }
      c.lineJoin = 'round'
      c.fillStyle = '#ffffff'
      c.strokeStyle = '#132e29'
      c.lineWidth = 2.5
      c.fill(pointer)
      c.stroke(pointer)
    }
    c.restore()
    return exportFrame()
  }
}

function encoder(file, rate, options) {
  const proc = spawn(
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(rate),
      '-vcodec',
      'png',
      '-i',
      'pipe:0',
      '-map_metadata',
      '-1',
      '-an',
      ...options,
      file,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] }
  )
  const closed = once(proc, 'close')
  return {
    async write(data) {
      if (!proc.stdin.write(data)) await once(proc.stdin, 'drain')
    },
    async end() {
      proc.stdin.end()
      const [code] = await closed
      if (code !== 0) throw Error('Could not encode ' + file)
    },
  }
}

function gifEncoder(file, rate, size) {
  return encoder(file, rate, [
    '-filter_complex',
    'scale=' +
      size +
      ':flags=lanczos,split[x][y];[x]palettegen=stats_mode=diff[p];[y][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    '-loop',
    '0',
  ])
}

async function render(page, lang, codex) {
  const logo = fs
    .readFileSync('src/ui/parts.tsx', 'utf8')
    .match(/<svg width="36"[\s\S]+?<\/svg>/)[0]
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    .replaceAll('strokeWidth', 'stroke-width')
    .replaceAll('strokeLinecap', 'stroke-linecap')
  const theme = {
    lang,
    logo,
    version: require('../package.json').version,
    font: base64(
      require.resolve('@fontsource-variable/nunito-sans/files/nunito-sans-latin-wght-normal.woff2')
    ),
  }
  if (codex) return require('./codex-gif.cjs')(page, theme, gifEncoder)
  const dir = path.join('work', 'demo', lang)
  const targets = JSON.parse(fs.readFileSync(path.join(dir, 'targets.json')))
  const suffix = lang === 'en' ? '' : '-zh-CN'
  const frames = scenes.map(([name, duration, chapter, en, zh]) => ({
    name,
    title: lang === 'en' ? en : zh,
    duration,
    chapter,
    box: targets[name],
    png: base64(path.join(dir, name + '.png')),
  }))
  await page.evaluate(compose, { ...theme, frames })
  const movie = encoder('release/PromptAcorn-demo' + suffix + '.mp4', fps, [
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-pix_fmt',
    'yuv420p',
    '-threads',
    '4',
    '-crf',
    '15',
    '-movflags',
    '+faststart',
  ])
  const gifFile = 'docs/media/demo' + suffix + '.gif'
  const gif = gifEncoder(gifFile, gifFps, '1008:720')
  try {
    for (const [index, { name, duration, box }] of frames.entries()) {
      const still = Buffer.from(await page.evaluate((i) => window.layout(i), index), 'base64')
      if (name === '06-selected') fs.writeFileSync('docs/media/settings' + suffix + '.png', still)
      const total = duration * fps
      const delay = box.focus ? 0.75 * fps : 0
      let data = still
      for (let i = 0; i < total; i++) {
        const travel = Math.max(0, Math.min(1, (i - delay + 1) / 13))
        const click = Math.max(0, 1 - (total - i - 1) / 7)
        if (name !== '08-partial' && (i === 0 || (i >= delay && i <= delay + 12) || click > 0)) {
          const png = await page.evaluate((args) => window.render(...args), [name, travel, click])
          data = Buffer.from(png, 'base64')
        }
        await movie.write(data)
        if (i % (fps / gifFps) === 0) await gif.write(data)
      }
      console.log(lang, name)
    }
  } finally {
    await Promise.all([movie.end(), gif.end()])
  }
  fs.copyFileSync(gifFile, 'release/PromptAcorn-demo' + suffix + '.gif')
}

async function main() {
  fs.mkdirSync('release', { recursive: true })
  fs.mkdirSync('docs/media', { recursive: true })
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--disable-background-networking'],
  })
  try {
    for (const lang of ['en', 'zh']) {
      const page = await browser.newPage()
      await page.route('**/*', (route) => route.abort())
      await render(page, lang, process.argv.includes('--codex'))
      await page.close()
    }
  } finally {
    await browser.close()
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
