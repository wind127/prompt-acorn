/** UI and release smoke test. Use only synthetic prompts and a fresh disposable profile.
 * Pass an unpacked executable path for a release build. No external model or clipboard access. */
const { _electron: electron } = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const http = require('node:http')
const { randomUUID } = require('node:crypto')
const { once } = require('node:events')
const { checkLanguages } = require('./language.cjs')
const root = path.join(__dirname, '..')
const work = path.join(root, 'work')
fs.mkdirSync(work, { recursive: true })
const home = fs.mkdtempSync(path.join(work, 'desktop-'))
const exe = process.argv[2] && path.resolve(process.argv[2])
const environment = { ...process.env, PROMPTACORN_HOME: home }
delete environment.ELECTRON_RUN_AS_NODE
let app, page
const faults = []
const asks = []
const testKey = randomUUID()
let lookups = 0
const note = 'Turn meeting notes into tasks. Don’t guess the owner.'
const template =
  'Turn {{meeting notes}} into an action list.\nFor each task, list the owner and deadline. Don’t guess the owner. Mark missing details as “To confirm”.\nKeep open proposals separate.'
const sample = 'Mia proposed a redesign. Send the budget by Friday. We haven’t picked a lead yet.'
const reply = 'Send the budget · To confirm · Friday\n\nOpen proposal\nRedesign the site.'
const server = http.createServer(async (req, res) => {
  let body = ''
  for await (const part of req) body += part
  if (req.method === 'GET' && req.url === '/v1/models') {
    assert.equal(body, '')
    assert.equal(req.headers.authorization, `Bearer ${testKey}`)
    lookups++
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ data: [{ id: 'demo-fixture' }] }))
    return
  }
  const request = JSON.parse(body)
  asks.push(request)
  const text =
    request.messages.length === 2
      ? template
      : request.messages[0].content.includes('into tasks')
        ? 'Send the budget by Friday. Owner to confirm.'
        : reply
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify({ choices: [{ message: { content: text }, finish_reason: 'stop' }] }))
})
async function boot() {
  app = await electron.launch({
    executablePath: exe || require('electron'),
    args: exe ? [] : [root],
    cwd: root,
    env: environment,
    timeout: 24000,
  })
  await app.evaluate(({ clipboard, dialog }, dir) => {
    clipboard.writeText = (text) => {
      global.testCopy = text
    }
    dialog.showSaveDialog = async (_w, options) => ({
      canceled: false,
      filePath: dir + '/export.' + options.filters[0].extensions[0],
    })
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir + '/export.json'] })
  }, home)
  page = await app
    .waitForEvent('window', { predicate: (w) => !w.url().includes('quick'), timeout: 1500 })
    .catch(() => null)
  page = app.windows().find((w) => w.url().endsWith('/index.html')) || page
  if (!page) page = await app.firstWindow()
  page.setDefaultTimeout(6500)
  page.on('pageerror', (e) => faults.push(e.message))
  await page.waitForSelector('main')
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.isVisible())
      .setContentSize(1280, 810)
  )
  await page.evaluate(() => document.fonts.ready)
}
async function snap(name, w = page) {
  await w.waitForTimeout(230)
  await w.screenshot({ path: path.join(work, name + '.png'), animations: 'disabled' })
}
async function scenario() {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  await boot()
  await page.evaluate(async () => {
    await window.acorn.configure({ lang: 'en' })
  })
  await page.reload()
  await page.waitForSelector('.welcome')
  await snap('welcome')
  const click = async (text) => page.getByRole('button', { name: text, exact: true }).click()
  const ctl = (s) => page.locator(s)
  // No network calls while writing, editing or searching.
  await ctl('.sheet textarea').fill(
    'Summarize {{article}} in three short paragraphs. Preserve dates and quotes.'
  )
  await checkLanguages(app, page)
  await ctl('.result').first().waitFor()
  await page.evaluate(async () => {
    const examples = [
      [
        'Research brief',
        'Research',
        'Summarize {{article}} in three short paragraphs. Preserve dates and quotes.',
      ],
      ['Release notes', 'Engineering', 'Draft a release note for {{changes}}. Explain how to upgrade.'],
      ['Weekly field notes', 'Writing', 'Turn these observations into a short story about {{subject}}.'],
      [
        'Code review',
        'Engineering',
        'Review {{diff}} for edge cases. For each finding, add a regression test.',
      ],
      [
        'Interview highlights',
        'Research',
        'Pull three key points from {{transcript}} and quote the evidence.',
      ],
      [
        'A clearer opening',
        'Writing',
        'Rewrite the opening paragraph of {{draft}}. Lead with a specific detail.',
      ],
    ]
    for (const [title, group, body] of examples) {
      const e = title === examples[0][0] ? (await acorn.list())[0] : await acorn.create(body)
      await acorn.update(e.id, { title, group, starred: title === 'Code review' })
    }
  })
  await page.reload()
  await ctl('.new').click()
  const quick = app.windows().find((w) => w.url().includes('?quick=1'))
  const input = quick.locator('textarea')
  await snap('blank', quick)
  await input.fill('Turn meeting notes into tasks.')
  await snap('partial', quick)
  await input.fill(note)
  await snap('quick', quick)
  await input.press('Control+Enter')
  await ctl('article h1').getByText(note.slice(0, 24), { exact: false }).waitFor()
  await ctl('button[title="Edit"]').click()
  await ctl('dialog input').nth(0).fill('Meeting follow-up')
  await ctl('dialog input').nth(1).fill('Work')
  await ctl('dialog input').nth(2).fill('meetings, actions')
  await click('Save changes')
  await page.getByRole('heading', { name: 'Meeting follow-up' }).waitFor()
  await ctl('button[title="Favorite"]').click()
  await ctl('.bar .starred').waitFor()
  await snap('saved')
  await click('Refine')
  await ctl('.studio textarea')
    .first()
    .evaluate((el) => {
      el.focus()
      el.setSelectionRange(el.value.indexOf('Don’t'), el.value.length)
    })
  await click('Keep selected wording')
  await ctl('.locked').waitFor()
  await ctl('.studio input').fill('Turn the notes into a variable. Separate proposals from decisions.')
  await click('Connect AI')
  const form = ctl('dialog').last()
  const service = form.getByLabel('AI service')
  assert.equal(await service.inputValue(), 'none')
  assert.equal(await form.locator('input').count(), 0)
  const shortcut = form.getByLabel('Global shortcut')
  await shortcut.selectOption('custom')
  await form.getByLabel('Shift', { exact: true }).check()
  await form.getByLabel('Shortcut key').selectOption('F3')
  await shortcut.selectOption('Ctrl+Alt+Space')
  await shortcut.selectOption('custom')
  assert.equal(await form.getByLabel('Shift', { exact: true }).isChecked(), true)
  assert.equal(await form.getByLabel('Shortcut key').inputValue(), 'F3')
  await shortcut.selectOption('Ctrl+Alt+Space')
  await service.selectOption('ollama')
  assert.equal(await form.locator('[type=password]').count(), 0)
  await service.selectOption('openai')
  assert.ok(await form.locator('#model').inputValue())
  await click('Save settings')
  await form.getByText('Enter your API key.').waitFor()
  await form.getByLabel('API key').fill('unused-credential')
  await service.selectOption('custom')
  assert.equal(await form.getByLabel('API key').inputValue(), '')
  await form.getByLabel('API base URL').fill('http://127.0.0.1:' + server.address().port + '/v1')
  await form.getByLabel('API key').fill(testKey)
  assert.equal(lookups, 0)
  await click('Load models')
  await form.locator('select#model').waitFor()
  assert.equal(await form.locator('#model').inputValue(), 'demo-fixture')
  assert.equal(lookups, 1)
  await click('Save settings')
  assert.equal(asks.length, 0)
  await snap('before')
  await click('Generate')
  await page.waitForFunction(() =>
    document.querySelector('[data-testid=candidate]').value.includes('{{meeting notes}}')
  )
  await snap('studio')
  await click('Changes')
  await ctl('.differences ins').first().waitFor()
  await snap('diff')
  await click('Changes')
  await click('Compare results')
  await ctl('.sample').fill(sample)
  await click('Run both')
  await ctl('.output').last().getByText('Send the budget', { exact: false }).waitFor()
  assert.equal(asks.length, 3)
  assert.ok(asks[1].messages[0].content.includes(sample) && asks[2].messages[0].content.includes(sample))
  await snap('compare')
  await click('Use new version')
  await ctl('.original').waitFor()
  await page.locator('[role=status]').waitFor({ state: 'detached' })
  await snap('library')
  await ctl('.search input').fill('into')
  await snap('typing')
  await ctl('.search input').fill('into tasks')
  await ctl('.result').filter({ hasText: 'First thought' }).waitFor()
  await snap('found')
  await ctl('.inputs textarea').fill(
    'Leo will update the guide by Tuesday. We still need someone to review it.'
  )
  await snap('ready')
  await ctl('[data-testid=copy]').click()
  assert.match(await app.evaluate(() => global.testCopy), /Leo will update/)
  await snap('copied')
  await ctl('button[title="Version history"]').click()
  await click('Restore')
  await ctl('dialog').waitFor({ state: 'detached' })
  const saved = await page.evaluate(async () => acorn.get((await acorn.list())[0].id))
  assert.equal(saved.body, note)
  assert.equal(saved.versions[0].body, template)
  await page.evaluate(
    async ({ id, template }) => {
      await acorn.update(id, { body: template })
      await acorn.exportBackup('json')
      await acorn.exportBackup('md')
      await acorn.remove(id)
      if ((await acorn.importBackup()) !== 1) throw Error('Restore failed')
      await acorn.configure({ lang: 'zh' })
    },
    { id: saved.id, template }
  )
  for (const file of ['preferences.json', 'export.json', 'export.md']) {
    assert.ok(!fs.readFileSync(path.join(home, file), 'utf8').includes(testKey))
  }
  await app.close()
  app = null
  await boot()
  await ctl('.original').waitFor()
  await page.getByText('全部提示词', { exact: true }).first().waitFor()
  assert.equal(await ctl('.inputs textarea').inputValue(), '')
  assert.equal(await page.evaluate(async () => (await acorn.settings()).hasKey), true)
  await click('设置')
  const savedForm = ctl('dialog')
  assert.equal(await savedForm.locator('#service').inputValue(), 'custom')
  assert.equal(await savedForm.locator('#model').inputValue(), 'demo-fixture')
  assert.equal(await savedForm.locator('[type=password]').inputValue(), '')
  await savedForm.locator('[type=password]').fill('   ')
  await click('获取模型')
  await savedForm.getByText('刷新列表').waitFor()
  assert.equal(lookups, 2)
  await savedForm.getByLabel('接口地址').fill('http://localhost:1234/v1')
  assert.equal(await savedForm.locator('#model').inputValue(), '')
  await click('取消')
  assert.equal(await page.evaluate(async () => (await acorn.settings()).hasKey), true)
  await snap('zh')
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.isVisible())
      .setSize(960, 650)
  )
  await page.waitForTimeout(250)
  assert.equal(await page.evaluate(() => document.querySelector('main').scrollWidth > innerWidth + 1), false)
  await snap('small')
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.isVisible())
      .setContentSize(1280, 810)
  )
  await page.evaluate(async () => {
    const z = await acorn.create('把会议记录变成待办，别猜负责人。')
    await acorn.update(z.id, {
      title: '会后行动清单',
      group: '项目推进',
      tags: ['会议', '待办'],
      starred: true,
      body: '从 {{会议记录}} 中提取已明确的待办，列出任务、负责人和截止日期。\n别猜负责人。未明确的信息写「待确认」。\n尚未决定的提议单独列出。',
    })
  })
  await page.reload()
  await ctl('.search input').fill('别猜')
  await ctl('.result').filter({ hasText: '来自原话' }).waitFor()
  await ctl('.inputs textarea').fill('小夏建议下月改版。周五前要交预算表，具体谁做还没定。')
  await snap('chinese')
  assert.deepEqual(faults, [])
  console.log(
    'PASS: first launch, shortcut capture and presets, group + tags, favorite, AI service presets and model discovery, protected AI rewrite, two test runs, original search, variable copy, rollback, export/reimport, encrypted key, restart, Simplified Chinese, minimum window size.'
  )
}
scenario()
  .catch(async (e) => {
    console.error(e, faults)
    if (page && !page.isClosed()) {
      console.error((await page.locator('body').innerText()).slice(-750))
      await snap('error').catch(() => {})
    }
    process.exitCode = 1
  })
  .finally(async () => {
    server.close()
    if (app) await app.close()
  })
