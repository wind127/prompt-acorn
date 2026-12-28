// Run inside smoke.cjs with its disposable profile, English test prompt and fake clipboard.
const assert = require('node:assert/strict')

async function checkEnglish(page) {
  const chinese = await page.evaluate(() => {
    const copy = document.body.cloneNode(true)
    copy.querySelector('option[value="zh"]')?.remove() // Language names use their native spelling.
    const labels = Array.from(copy.querySelectorAll('*')).flatMap((el) =>
      ['title', 'placeholder', 'aria-label', 'label', 'alt'].map((attr) => el.getAttribute(attr) ?? '')
    )
    return [copy.textContent, ...labels].filter((text) => /\p{Script=Han}/u.test(text))
  })
  assert.deepEqual(chinese, [])
}

async function checkLanguages(app, page) {
  const find = (selector) => page.locator(selector)
  const quick = app.windows().find((w) => w.url().includes('?quick=1'))
  quick.setDefaultTimeout(6500)
  const draft = 'Unfinished quick draft'
  const first = await find('.sheet textarea').inputValue()
  await find('.new').click()
  await quick.locator('textarea').fill(draft)
  await app.evaluate(({ Tray, dialog }) => {
    const setMenu = Tray.prototype.setContextMenu
    const setTip = Tray.prototype.setToolTip
    const open = dialog.showOpenDialog
    const save = dialog.showSaveDialog
    Tray.prototype.setContextMenu = function (menu) {
      global.testTray = menu.items.filter((item) => item.type !== 'separator').map((item) => item.label)
      return setMenu.call(this, menu)
    }
    Tray.prototype.setToolTip = function (text) {
      global.testTip = text
      return setTip.call(this, text)
    }
    dialog.showOpenDialog = async (win, options) => {
      global.testOpenTitle = options.title
      return open(win, options) // No export exists yet. Import will fail.
    }
    dialog.showSaveDialog = async (_win, options) => {
      global.testSaveTitle = options.title
      return { canceled: true }
    }
    global.restoreLanguageFixtures = () => {
      Tray.prototype.setContextMenu = setMenu
      Tray.prototype.setToolTip = setTip
      dialog.showOpenDialog = open
      dialog.showSaveDialog = save
    }
  })

  // Use the actual settings form. Never reload or reopen the second window to see changes.
  async function change(lang, { fromStudio = false, notification } = {}) {
    const zh = lang === 'zh'
    await find(fromStudio ? 'dialog footer .soft' : '.utilities button:last-child').click()
    const form = find('dialog:has(.preferences)')
    if (zh) await checkEnglish(page)
    await form.locator('.pair select').first().selectOption(lang)
    const save = form.locator('footer .primary')
    if (fromStudio) {
      await form.locator('#service').selectOption('custom')
      await form.locator('[placeholder="https://example.com/v1"]').fill('invalid')
      await form.locator('#model').fill('fixture')
      await save.click()
      await form.getByRole('alert').waitFor()
      assert.match(await form.getByRole('alert').innerText(), zh ? /Use an HTTPS/ : /请使用 HTTPS/)
      assert.equal(await page.evaluate(() => acorn.settings().then((s) => s.lang)), zh ? 'en' : 'zh')
      await form.locator('#service').selectOption('none')
    }
    await save.click()
    await form.waitFor({ state: 'detached' })
    // Check short-lived feedback before waiting for the other window and the tray.
    if (notification) assert.equal(await find('[role=status]').textContent(), notification)
    const title = zh ? '橡果签 · PromptAcorn' : 'PromptAcorn'
    for (const window of [page, quick]) {
      await window.locator(zh ? 'html[lang="zh-CN"]' : 'html[lang="en"]').waitFor({ state: 'attached' })
      assert.equal(await window.title(), title)
      if (!zh) await checkEnglish(window)
    }
    assert.equal(await find('.brand').innerText(), zh ? '橡果签' : 'PromptAcorn')
    assert.equal(await quick.locator('header b').innerText(), zh ? '随手记' : 'Quick capture')
    assert.equal(await quick.locator('textarea').inputValue(), draft)
    assert.equal(await quick.locator('textarea').getAttribute('aria-label'), zh ? '灵感' : 'Your idea')
    assert.equal(await app.evaluate(() => global.testTip), title)
    assert.deepEqual(
      await app.evaluate(() => global.testTray),
      zh ? ['打开橡果签', '快速记录', '退出'] : ['Open PromptAcorn', 'Quick capture', 'Quit']
    )
  }

  for (const lang of ['zh', 'en']) {
    await change(lang)
    assert.equal(
      await find('.welcome h1').innerText(),
      lang === 'zh' ? '刚才想到什么了？' : 'What just came to mind?'
    )
    assert.equal(await find('.sheet textarea').inputValue(), first)
  }
  await find('.sheet textarea').press('Control+Enter')
  await find('.reading').waitFor()
  await find('.inputs textarea').fill('Variable input')
  await find('.reading footer .soft').click()
  await find('[data-testid=candidate]').fill('Read {{article}}')
  await find('.diff-toggle').click()
  await checkEnglish(page)
  await find('.tabs button:last-child').click()
  await find('.sample').fill('Example input')
  for (const lang of ['zh', 'en']) {
    await change(lang, { fromStudio: true })
    assert.equal(await find('.tabs .active').innerText(), lang === 'zh' ? '效果对比' : 'Compare results')
    assert.equal(await find('.sample').inputValue(), 'Example input')
  }
  await find('.tabs button:first-child').click()
  assert.equal(await find('[data-testid=candidate]').inputValue(), 'Read {{article}}')
  const close = () => find('dialog header button').first().click()
  await close()
  assert.equal(await find('.inputs textarea').inputValue(), 'Variable input')

  for (const zh of [false, true]) {
    const t = (en, cn) => (zh ? cn : en)
    // The empty search at the end of each pass unmounts the detail view.
    await find('.inputs textarea').fill('Variable input')
    for (const title of [t('Edit', '编辑'), t('Delete', '删除'), t('Version history', '版本历史')]) {
      await page.getByTitle(title, { exact: true }).click()
      if (!zh) await checkEnglish(page)
      if (title === t('Version history', '版本历史')) {
        const expected = await page.evaluate(
          async (locale) => {
            const [current] = await acorn.list()
            return new Date(current.updated).toLocaleString(locale)
          },
          t('en-US', 'zh-CN')
        )
        assert.equal(await find('.rev small').first().textContent(), expected)
      }
      await close()
    }
    await find('.utilities button:first-child').click()
    await find('dialog section button:first-of-type').click()
    await find('dialog section button:last-of-type').click()
    await find('dialog [role=alert]').waitFor()
    assert.match(await find('dialog [role=alert]').innerText(), zh ? /导入失败/ : /Cannot import/)
    assert.deepEqual(await app.evaluate(() => [global.testSaveTitle, global.testOpenTitle]), [
      t('Export prompt library', '导出提示词库'),
      t('Merge JSON backup', '合并 JSON 备份'),
    ])
    if (!zh) await checkEnglish(page)
    await close()
    await find('.reading footer .text').click()
    const copied = ['Template copied with placeholders', '已复制含变量的模板']
    await find('[role=status]').waitFor()
    assert.equal(await find('[role=status]').innerText(), t(...copied))
    await change(zh ? 'en' : 'zh', { notification: zh ? copied[0] : copied[1] })
    assert.equal(await find('.inputs textarea').inputValue(), 'Variable input')
    await find('[type=search]').fill('no such prompt')
    await find('main > .empty').waitFor()
    assert.equal(await find('main > .empty').innerText(), zh ? 'Ready for your next idea' : '等你下一个灵感')
    await find('[type=search]').fill('')
    await find('.reading').waitFor()
  }
  await quick.locator('textarea').fill('')
  await quick.locator('header button').click()
  await app.evaluate(() => global.restoreLanguageFixtures())
  console.log(
    'PASS: live language changes in both directions, drafts, menus, dates, errors and notifications.'
  )
}

module.exports = { checkLanguages }
