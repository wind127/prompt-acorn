/** Capture the unpacked Windows app on a private desktop. Only synthetic notes and in-memory replies. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { _electron: electron } = require('playwright-core')

const root = path.join(__dirname, '..')
const codex = process.argv[3] === '--codex'
const output = path.join(root, 'work', 'demo', codex ? 'codex' : '')
const exe = path.resolve(process.argv[2])
const manifest = require(path.join(path.dirname(exe), 'resources/app/package.json'))
assert.equal(manifest.name, 'prompt-acorn')
assert.equal(manifest.version, '1.0.2')

const samples = {
  en: {
    codex: {
      title: 'Export tests',
      prompt: 'Add export tests for empty tables, Chinese filenames and duplicate filenames.',
      query: 'Chinese filenames',
    },
    examples: [
      ['Interview highlights', 'Research', 'Find three themes in the transcript. Quote one line for each.'],
      ['Release notes', 'Engineering', 'Explain what changed and how to upgrade.'],
      ['A clearer opening', 'Writing', 'Rewrite the first paragraph. Lead with a concrete detail.'],
      [
        'Code review',
        'Engineering',
        'Review the changes for edge cases. Suggest a test for each finding.',
        true,
      ],
      [
        'Weekly update',
        'Work',
        'Summarize the week in three bullets.\nList decisions, next steps and open questions.',
      ],
    ],
    partial: 'Turn meeting notes into tasks.',
    note: 'Turn meeting notes into tasks. Don’t guess the owner.',
    locked: 'Don’t guess the owner.',
    goal: 'Make the notes a variable. Separate proposals from decisions.',
    template:
      'Turn {{meeting notes}} into an action list.\nList the owner and deadline for each task. Don’t guess the owner. Mark missing details as “To confirm”.\nList open proposals separately.',
    title: 'Meeting action list',
    query: 'into tasks',
    sample: 'Mia will send the budget by Friday. We still need a reviewer.',
  },
  zh: {
    codex: {
      title: '导出功能测试',
      prompt: '给导出功能补测试，覆盖空表、中文文件名和同名文件。',
      query: '中文文件名',
    },
    examples: [
      ['访谈要点', '研究', '从访谈记录里找出三个主题，每个主题引用一句原话。'],
      ['更新说明', '开发', '列出这次更新的变化，说明如何升级。'],
      ['改写开头', '写作', '重写第一段，用一个具体的细节开头。'],
      ['代码审查', '开发', '检查本次修改中的边界情况，为每个问题补一个测试。', true],
      ['本周进展', '工作', '用三条要点总结本周进展。\n分别列出已定事项、下一步计划和待确认的问题。'],
    ],
    partial: '把会议记录变成待办，',
    note: '把会议记录变成待办，别猜负责人。',
    locked: '别猜负责人',
    goal: '把会议记录设为变量，区分提议和已定事项。',
    template:
      '从 {{会议记录}} 中提取已确定的待办。\n逐项列出负责人和截止日期。别猜负责人。未明确的信息写「待确认」。\n尚未决定的提议单独列出。',
    title: '会后行动清单',
    query: '变成待办',
    sample: '小夏会在周五前发出预算表，审核人还没定。',
  },
}

async function captureCodex(lang, page, quick, frame) {
  const { title, prompt, query } = samples[lang].codex
  const readme = fs.readFileSync(path.join(root, lang === 'zh' ? 'README.zh-CN.md' : 'README.md'), 'utf8')
  assert(readme.includes('> ' + prompt) && readme.includes(query))
  await page.evaluate(() => acorn.showQuick())
  const input = quick.locator('textarea')
  await input.focus()
  assert.equal(await input.inputValue(), '')
  await frame('01-empty', input, quick)
  // One renderer-only insertion models a paste without reading or writing the system clipboard.
  await quick.keyboard.insertText(prompt)
  assert.equal(await input.inputValue(), prompt)
  await frame('02-pasted', input, quick)
  await input.press('Control+Enter')
  const content = page.locator('.template p')
  await content.filter({ hasText: prompt }).waitFor()
  await page.locator(lang === 'zh' ? 'button[title="编辑"]' : 'button[title="Edit"]').click()
  await page.locator('dialog input[data-start]').fill(title)
  await page.locator('dialog footer .primary').click()
  await page.getByRole('heading', { name: title, exact: true }).waitFor()
  const inbox = page.locator('.tree button').filter({ hasText: lang === 'zh' ? '收件箱' : 'Inbox' })
  await inbox.click()
  assert.equal(await content.textContent(), prompt)
  assert((await page.locator('.result').count()) > 1)
  const search = page.locator('.search input')
  await frame('03-saved', search)
  await inbox.press('Control+k')
  assert(await search.evaluate((el) => document.activeElement === el))
  await search.fill(query)
  await page.locator('.result.active mark').waitFor()
  assert.equal(await page.locator('.template mark').textContent(), query)
  const copy = page.locator('[data-testid=copy]')
  await frame('04-search', copy)
  await copy.click()
  await page.getByRole('button', { name: lang === 'zh' ? '已复制' : 'Copied', exact: true }).waitFor()
  await frame('05-copied', copy)
  return { prompt, query }
}

async function capture(lang) {
  const data = samples[lang]
  const dir = path.join(output, lang)
  fs.mkdirSync(dir, { recursive: true })
  const env = { ...process.env, PROMPTACORN_HOME: fs.mkdtempSync(path.join(output, 'profile-')) }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({
    executablePath: exe,
    cwd: root,
    env,
    args: ['--force-device-scale-factor=2'],
    timeout: 24000,
  })
  try {
    await app.evaluate(({ clipboard }, fixture) => {
      global.demo = { lookups: 0, rewrites: 0, unexpected: 0, copied: '' }
      clipboard.writeText = (text) => {
        global.demo.copied = text
      }
      global.fetch = async (url, options) => {
        const base = 'http://localhost:11434/v1'
        if (!options.headers.Authorization) {
          if (url === base + '/models' && options.method === 'GET' && !options.body) {
            global.demo.lookups++
            return Response.json({ data: [{ id: 'qwen3:8b' }, { id: 'llama3.2:3b' }] })
          }
          if (url === base + '/chat/completions' && options.method === 'POST') {
            const { model, messages } = JSON.parse(options.body)
            const { draft, locked, goal } = JSON.parse(messages[1].content)
            if (
              model === 'qwen3:8b' &&
              draft === fixture.note &&
              locked === fixture.locked &&
              goal === fixture.goal
            ) {
              global.demo.rewrites++
              return Response.json({
                choices: [{ message: { content: fixture.template }, finish_reason: 'stop' }],
              })
            }
          }
        }
        global.demo.unexpected++
        throw Error('Unexpected demo request')
      }
    }, data)
    const windows = async (suffix) => {
      for (let i = 0; i < 120; i++) {
        const window = app.windows().find((w) => w.url().endsWith(suffix))
        if (window) return window
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      throw Error('Missing application window')
    }
    const page = await windows('/index.html')
    const quick = await windows('?quick=1')
    if (codex) {
      // Simulate shortcut availability on the isolated desktop. Open Quick capture via IPC only.
      await app.evaluate(({ globalShortcut }) => {
        globalShortcut.isRegistered = (key) => key === 'Ctrl+Alt+Space'
      })
    }
    const faults = []
    for (const w of [page, quick]) {
      w.setDefaultTimeout(7500)
      w.on('pageerror', (e) => faults.push(e.name))
    }
    await page.waitForSelector('.welcome')
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().endsWith('/index.html'))
        .setContentSize(1280, 810)
    })
    const initialShortcut = codex ? 'Ctrl+Alt+Space' : 'Ctrl+Alt+N'
    const initial = await page.evaluate(
      async ({ lang, examples, shortcut }) => {
        const prefs = await acorn.configure({ lang, shortcut })
        for (const [title, group, body, starred = false] of examples) {
          const entry = await acorn.create(body)
          await acorn.update(entry.id, { title, group, starred })
        }
        return prefs
      },
      {
        lang,
        examples: codex
          ? data.examples.map(([title, , body, starred]) => [title, '', body, Boolean(starred)])
          : data.examples,
        shortcut: initialShortcut,
      }
    )
    assert(initial.shortcutActive && initial.shortcut === initialShortcut)
    await page.reload()
    await page.locator('article h1').waitFor()
    assert.equal(await page.locator('.result .starred').count(), 1)
    const mainSession = await page.context().newCDPSession(page)
    const quickSession = await quick.context().newCDPSession(quick)
    const targets = {}
    const frame = async (name, target, w = page, focus) => {
      const session = w === page ? mainSession : quickSession
      const [width, height] = w === quick ? [600, 300] : codex ? [1216, 540] : [1280, 810]
      await session.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 2,
        mobile: false,
      })
      await target.hover()
      await w.evaluate(() => document.fonts.ready)
      await w.waitForTimeout(240)
      const size = await w.evaluate(() => [innerWidth, innerHeight])
      assert.deepEqual(size, [width, height])
      const box = await target.boundingBox()
      assert(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= size[0] && box.y + box.height <= size[1])
      if (focus) {
        box.focus = await focus.boundingBox()
        assert(box.focus)
      }
      targets[name] = box
      assert.equal(await w.locator('[role=alert],.shortcut.warning').count(), 0)
      const png = await w.screenshot({
        clip: { x: 0, y: 0, width: size[0], height: size[1] },
        animations: 'disabled',
        caret: 'hide',
        scale: 'device',
      })
      assert.deepEqual(
        [png.readUInt32BE(16), png.readUInt32BE(20)],
        size.map((d) => 2 * d)
      )
      fs.writeFileSync(path.join(dir, name + '.png'), png)
      console.log(lang, name)
    }
    const finish = async (count, copied) => {
      assert.deepEqual(await app.evaluate(() => global.demo), {
        lookups: count,
        rewrites: count,
        unexpected: 0,
        copied,
      })
      assert.deepEqual(faults, [])
      fs.writeFileSync(path.join(dir, 'targets.json'), JSON.stringify(targets, null, 2) + '\n')
    }
    if (codex) {
      Object.assign(targets, await captureCodex(lang, page, quick, frame))
      await finish(0, targets.prompt)
      return
    }
    const ctl = (selector) => page.locator(selector)
    const settings = ctl('.utilities button').last()
    await frame('01-home', settings)
    await settings.click()
    const shortcut = ctl('select[name=shortcut]')
    const service = ctl('#service')
    assert.equal(await shortcut.inputValue(), initial.shortcut)
    assert.equal(await service.inputValue(), 'none')
    await frame('02-settings', shortcut)
    await shortcut.selectOption('Ctrl+Alt+K')
    await frame('03-shortcut', service)
    await service.selectOption('ollama')
    const load = ctl('.model-controls button.soft')
    await frame('04-service', load, page, ctl('.endpoint'))
    await load.click()
    const model = ctl('select#model')
    assert.equal(await model.inputValue(), '')
    await frame('05-models', model)
    await model.selectOption('qwen3:8b')
    const save = ctl('dialog footer .primary')
    await frame('06-selected', save)
    await save.click()
    await ctl('dialog').waitFor({ state: 'detached' })
    const prefs = await page.evaluate(() => acorn.settings())
    assert(
      prefs.shortcutActive && prefs.shortcut === 'Ctrl+Alt+K' && prefs.model === 'qwen3:8b' && !prefs.hasKey
    )
    await frame('07-saved', ctl('.shortcut'))
    await ctl('.shortcut').click()
    const input = quick.locator('textarea')
    await input.fill(data.partial)
    await frame('08-partial', input, quick)
    await input.fill(data.note)
    await frame('09-quick', quick.locator('footer .primary'), quick)
    await input.press('Control+Enter')
    await ctl('.template p').filter({ hasText: data.note }).waitFor()
    const refine = ctl('article footer .soft')
    await frame('10-note', refine)
    await refine.click()
    await ctl('.studio textarea')
      .first()
      .evaluate((el, phrase) => {
        el.focus()
        const start = el.value.indexOf(phrase)
        el.setSelectionRange(start, start + phrase.length)
      }, data.locked)
    await ctl('.lock-action').click()
    await ctl('.locked').waitFor()
    await ctl('.studio input').fill(data.goal)
    const generate = ctl('dialog footer .soft')
    await frame('11-lock', generate, page, ctl('.locked'))
    await generate.click()
    await page.waitForFunction(
      (text) => document.querySelector('[data-testid=candidate]')?.value === text,
      data.template
    )
    await frame('12-refine', save)
    await save.click()
    await ctl('.original').waitFor()
    await ctl(lang === 'zh' ? 'button[title="编辑"]' : 'button[title="Edit"]').click()
    await ctl('dialog input[data-start]').fill(data.title)
    await save.click()
    await page.getByRole('heading', { name: data.title, exact: true }).waitFor()
    await ctl('[role=status]').waitFor({ state: 'detached' })
    const search = ctl('.search input')
    await search.press('Control+k')
    await search.fill(data.query)
    await ctl('.result [data-source=original]').waitFor()
    assert.equal(await ctl('article h1, .template p').locator('mark').count(), 0)
    assert.equal(await ctl('.original mark').innerText(), data.query)
    const variable = ctl('.inputs textarea')
    await frame('13-search', variable, page, ctl('.search'))
    await variable.fill(data.sample)
    const copy = ctl('[data-testid=copy]')
    await frame('14-ready', copy, page, variable)
    await copy.click()
    await page.getByRole('button', { name: lang === 'zh' ? '已复制' : 'Copied', exact: true }).waitFor()
    await frame('15-copied', copy)
    await finish(1, data.template.replace(/{{[^}]+}}/, data.sample))
  } finally {
    await app.close()
  }
}

capture('en')
  .then(() => capture('zh'))
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
