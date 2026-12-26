/** Render the Codex illustration and the packaged app captures. See docs/development.md. */
const fs = require('node:fs')
const path = require('node:path')

// Tenths of a second, section, view, shortcut, caption.
const steps = [
  [15, 0, 'suggest', '', 'Codex suggests the rest of your prompt', 'Codex 在输入框里补全了提示词'],
  [10, 0, 'accept', '', 'Accept the suggestion', '接受补全，先不发送'],
  [12, 0, 'select', 'Ctrl A', 'Select the whole prompt', '全选提示词'],
  [15, 0, 'cut', 'Ctrl X', 'Cut it for later', '剪切，留到修好后再用'],
  [16, 1, '01-empty', 'Ctrl Alt Space', 'Open Quick capture', '打开橡果签「随手记」'],
  [15, 1, '02-pasted', 'Ctrl V', 'Paste the prompt from Codex', '粘贴从 Codex 剪切的提示词'],
  [12, 1, 'save', 'Ctrl Enter', 'Save to Inbox', '保存到收件箱'],
  [13, 1, '03-saved', '', 'Later, open Inbox', '稍后，打开收件箱'],
  [18, 2, '04-search', 'Ctrl K', 'After the fix, search for “Chinese filenames”', '修好后，搜「中文文件名」'],
  [12, 2, 'copy', '', 'Click Copy prompt', '点击「复制提示词」'],
  [7, 2, '05-copied', '', 'Copied', '已复制'],
  [15, 2, 'return', 'Ctrl V', 'Paste it back into Codex', '粘回 Codex 输入框'],
]

// No real Codex session, OS clipboard or network is involved.
async function prepare({ lang, version, logo, font, images, targets }) {
  document.fonts.add(
    await new FontFace('Nunito', 'url(data:font/woff2;base64,' + font + ')', { weight: '200 1000' }).load()
  )
  const zh = lang === 'zh'
  const canvas = document.createElement('canvas')
  canvas.width = 1008
  canvas.height = 620
  const c = canvas.getContext('2d', { alpha: false })
  c.textBaseline = 'middle'
  c.imageSmoothingQuality = 'high'
  const ink = '#123d34',
    amber = '#ffb55b',
    white = '#ffffff'
  const drawText = (str, x, y, size, color, weight = 800, align = 'left') => {
    c.font = weight + ' ' + size + 'px Nunito, "Microsoft YaHei UI", sans-serif'
    c.fillStyle = color
    c.textAlign = align
    c.fillText(str, x, y)
    return c.measureText(str).width
  }
  const box = (x, y, w, h, r, fill, stroke, line = 2) => {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = line
      c.stroke()
    }
  }
  const load = async (src) => {
    const img = new Image()
    img.src = src
    await img.decode()
    return img
  }
  const acorn = await load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logo))
  for (const name of Object.keys(images)) images[name] = await load('data:image/png;base64,' + images[name])
  function header(section, progress) {
    box(0, 0, 1008, 620, 0, ink)
    c.drawImage(acorn, 23, 15, 41, 43)
    const brand = drawText(zh ? '橡果签' : 'PromptAcorn', 72, 39, 28, white)
    drawText('v' + version, brand + 84, 40, 19, amber)
    const titles = zh ? ['剪切', '暂存', '复用'] : ['Cut', 'Save', 'Reuse']
    titles.forEach((title, i) => {
      const x = zh ? 638 + i * 121 : 602 + i * 130
      box(x, 24, 29, 29, 15, i === section ? amber : '#325d50')
      drawText(String(i + 1), x + 14.5, 39, 18, i === section ? ink : '#c6ded5', 900, 'center')
      drawText(title, x + 40, 39, 22, i === section ? white : '#c6ded5')
    })
    box(24, 72, 960, 4, 2, '#396257')
    box(24, 72, 960 * progress, 4, 2, amber)
  }
  function footer(keys, caption, down) {
    c.font = '800 27px Nunito, "Microsoft YaHei UI", sans-serif'
    const titleWidth = c.measureText(caption).width
    const caps = keys ? keys.split(' ') : []
    c.font = '800 23px Nunito'
    const sizes = caps.map((k) => Math.max(46, c.measureText(k).width + 26))
    const total = sizes.reduce((sum, w) => sum + w + 24, 0) + titleWidth
    let x = (canvas.width - total) / 2
    for (const [i, key] of caps.entries()) {
      const w = sizes[i]
      box(x, 550, w, 45, 9, '#c77930')
      box(x, 546 + (down ? 4 : 0), w, 44, 9, amber)
      drawText(key, x + w / 2, 569 + (down ? 4 : 0), 23, ink, 900, 'center')
      if (i < caps.length - 1) drawText('+', x + w + 12, 570, 20, white, 700, 'center')
      x += w + 24
    }
    drawText(caption, x, 570, 27, white)
  }
  function composer(view, tick) {
    // A deliberately simplified, labelled input field with a synthetic completion.
    box(78, 95, 852, 426, 20, '#f6f7f7')
    box(78, 95, 852, 74, [20, 20, 0, 0], white)
    box(102, 114, 36, 36, 10, '#26282a')
    drawText('>_', 120, 131, 19, white, 800, 'center')
    drawText('Codex', 151, 134, 26, '#1d2327')
    drawText(zh ? '输入框示意' : 'Illustrated input', 900, 134, 18, '#61716e', 700, 'right')
    box(107, 206, 794, 244, 30, white, '#c9d1d1')
    const cut = view === 'cut'
    const gray = '#737e84'
    const black = '#172326'
    const { prompt } = targets
    const prefix = zh ? '给导出功能补测试' : 'Add export tests'
    const lines = zh
      ? [prompt]
      : [prompt.slice(0, prompt.indexOf(' and ')), prompt.slice(prompt.indexOf(' and ') + 1)]
    for (const [i, line] of lines.entries()) {
      const y = 257 + i * 43
      const size = zh ? 27 : 26
      if (cut) {
        drawText(zh ? '输入新任务…' : 'Describe a task…', 138, y, size, gray, 500)
        box(135, y - 17, 2, 34, 1, black)
        break
      }
      c.font = '600 ' + size + 'px Nunito, "Microsoft YaHei UI", sans-serif'
      const width = c.measureText(line).width
      if (width > 737) throw Error('Example overflows the illustrated input')
      if (view === 'select') box(135, y - 20, width + 7, 41, 2, '#b6d9ff')
      if (view === 'suggest') {
        const typed = i === 0 ? prefix : ''
        let n = Math.floor((Math.max(0, tick - 1) * prompt.length) / 6)
        if (i) n -= lines[0].length - prefix.length
        const x = 138 + drawText(typed, 138, y, size, black, 600)
        drawText(line.slice(typed.length, typed.length + Math.max(0, n)), x, y, size, gray, 600)
        if (!i) box(x, y - 17, 2, 34, 1, ink)
      } else {
        drawText(line, 138, y, size, black, 600)
        if (view !== 'select' && i === lines.length - 1) box(140 + width, y - 17, 2, 34, 1, ink)
      }
    }
    drawText('+', 151, 402, 37, '#596267', 500, 'center')
    box(825, 375, 52, 52, 26, cut ? '#c3c8ca' : '#202528')
    c.strokeStyle = white
    c.lineWidth = 3
    c.lineCap = 'round'
    c.stroke(new Path2D('M851 412V390 M841 400L851 390L861 400'))
  }
  window.draw = ([, section, view, keys, en, cn], tick, progress) => {
    header(section, progress)
    const name = view === 'save' ? '02-pasted' : view === 'copy' ? '04-search' : view
    const img = images[name]
    if (!img) composer(view, tick)
    else {
      const w = img.width === 1200 ? 852 : 960
      const h = (w * img.height) / img.width
      const x = (1008 - w) / 2,
        y = 308 - h / 2
      c.save()
      box(x, y, w, h, 18)
      c.clip()
      c.drawImage(img, x, y, w, h)
      c.restore()
      if (view === 'copy' || view === '05-copied') {
        const target = targets[name]
        const scale = (2 * w) / img.width
        box(
          x + scale * target.x - 4,
          y + scale * target.y - 4,
          scale * target.width + 8,
          scale * target.height + 8,
          10,
          null,
          '#ee9229',
          3
        )
      }
    }
    footer(keys, zh ? cn : en, tick < 2)
    return canvas.toDataURL().split(',')[1]
  }
}

module.exports = async function renderCodex(page, theme, gifEncoder) {
  const dir = path.join('work', 'demo', 'codex', theme.lang)
  const targets = JSON.parse(fs.readFileSync(path.join(dir, 'targets.json')))
  const images = {}
  for (const key of ['01-empty', '02-pasted', '03-saved', '04-search', '05-copied']) {
    images[key] = fs.readFileSync(path.join(dir, key + '.png')).toString('base64')
  }
  await page.evaluate(prepare, { ...theme, images, targets })
  const base = 'docs/media/codex' + (theme.lang === 'zh' ? '-zh-CN' : '')
  const gif = gifEncoder(base + '.gif', 10, '1008:620')
  const total = steps.reduce((n, [length]) => n + length, 0)
  let frame = 0
  try {
    for (const step of steps) {
      for (let tick = 0; tick < step[0]; tick++) {
        const png = await page.evaluate((args) => window.draw(...args), [step, tick, ++frame / total])
        const data = Buffer.from(png, 'base64')
        if (step[2] === '02-pasted' && tick === 4) fs.writeFileSync(base + '.png', data)
        await gif.write(data)
      }
    }
  } finally {
    await gif.end()
  }
  console.log(base, frame, 'frames')
}
