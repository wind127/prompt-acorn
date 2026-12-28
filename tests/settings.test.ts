import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { normalizeShortcut, Preferences, type Vault } from '../src/settings'

const testVault: Vault = {
  async seal(value) { return Buffer.from(value).toString('base64') },
  async open(value) { return Buffer.from(value, 'base64').toString() }
}
function createPrefs(vault = testVault) {
  const file = join(mkdtempSync(join(tmpdir(), 'prompt-acorn-test-')), 'prefs.json')
  const prefs = new Preferences(file, vault, 'en')
  const keys = new Set([prefs.shortcut])
  const bind = (key: string) => {
    if (keys.has(key)) return false
    keys.add(key)
    return true
  }
  const unbind = (key: string) => keys.delete(key)
  return { file, prefs, keys, bind, unbind }
}

test('shortcut grammar is normalized and requires distinct modifiers', () => {
  assert.equal(normalizeShortcut('alt + control + Space', 'en'), 'Ctrl+Alt+Space')
  assert.equal(normalizeShortcut('CTRL+SHIFT+f12', 'zh'), 'Ctrl+Shift+F12')
  for (const value of ['a', 'Ctrl+A+A', 'Alt+Alt+F2', 'Control+Ctrl+A', 'Shift+F30', 'Cmd+']) {
    assert.throws(() => normalizeShortcut(value, 'en'))
  }
})

test('save never exposes a key and restart recovers the encrypted settings', async () => {
  const { file, prefs, keys, bind, unbind } = createPrefs()
  const token = randomUUID()
  await prefs.save({ shortcut: 'Ctrl+Alt+K', lang: 'zh', endpoint: 'https://api.example.org/v1', model: 'unit', key: token }, bind, unbind)
  assert.deepEqual([...keys], ['Ctrl+Alt+K'])
  const serialized = readFileSync(file, 'utf8')
  assert.ok(!serialized.includes(token))
  assert.doesNotMatch(serialized, /example\.org|unit/)
  assert.deepEqual(prefs.publicSettings(true), {
    shortcut: 'Ctrl+Alt+K', lang: 'zh', endpoint: 'https://api.example.org/v1',
    model: 'unit', hasKey: true, shortcutActive: true
  })
  const restarted = new Preferences(file, testVault, 'en')
  await restarted.load()
  assert.deepEqual(restarted.publicSettings(false), prefs.publicSettings(false))
  assert.equal(restarted.ai.key, token)
})

test('endpoint changes cannot inherit an unrelated API key', async () => {
  const { prefs, bind, unbind } = createPrefs()
  await prefs.save({ endpoint: 'https://api.example.org/v1', key: 'test' }, bind, unbind)
  await prefs.save({ model: 'second', endpoint: 'https://api.example.org/v1/' }, bind, unbind)
  assert.equal(prefs.ai.key, 'test')
  await assert.rejects(prefs.save({ lang: 'zh', endpoint: 'https://other.example.org' }, bind, unbind), /clear/)
  assert.equal(prefs.ai.endpoint, 'https://api.example.org/v1/')
  await prefs.save({ endpoint: 'http://localhost:1234', key: '' }, bind, unbind)
  assert.equal(prefs.ai.key, '')
  assert.equal(prefs.publicSettings(false).hasKey, false)
})

test('a conflict rejects the whole update and leaves the original registration and file intact', async () => {
  const { prefs, keys, file, bind, unbind } = createPrefs()
  await prefs.save({ lang: 'en' }, bind, unbind)
  const raw = readFileSync(file, 'utf8')
  await assert.rejects(prefs.save({ shortcut: 'Alt+F2', lang: 'zh' }, () => false, unbind), /shortcut is unavailable/)
  assert.deepEqual([...keys], ['Ctrl+Alt+Space'])
  assert.equal(prefs.lang, 'en')
  assert.equal(readFileSync(file, 'utf8'), raw)
})

test('save errors use the active language until a language change succeeds', async () => {
  const { prefs, bind, unbind } = createPrefs()
  for (const [active, lang] of [['en', 'zh'], ['zh', 'en']] as const) {
    const zh = active === 'zh'
    await assert.rejects(prefs.save({ lang, endpoint: 'invalid' }, bind, unbind),
      zh ? /请使用 HTTPS/ : /Use an HTTPS/)
    await assert.rejects(prefs.save({ lang, shortcut: 'X' }, bind, unbind),
      zh ? /请使用组合键/ : /Use a shortcut/)
    await assert.rejects(prefs.save({ lang, shortcut: 'Alt+F2' }, () => false, unbind),
      zh ? /快捷键已占用/ : /shortcut is unavailable/)
    assert.equal(prefs.lang, active)
    await prefs.save({ lang }, bind, unbind)
    assert.equal(prefs.lang, lang)
  }
})

test('failed writes roll back new keyboard registrations', async () => {
  const { keys, file, bind, unbind } = createPrefs()
  const prefs = new Preferences(join(file, 'invalid'), testVault, 'en')
  await assert.rejects(prefs.save({ lang: 'zh', shortcut: 'Ctrl+Alt+X' }, bind, unbind), /Cannot write/)
  assert.deepEqual([...keys], ['Ctrl+Alt+Space'])
})

test('unreadable keyring does not prevent recording or silently overwrite credentials', async () => {
  const { prefs, file, bind, unbind } = createPrefs()
  await prefs.save({ endpoint: 'https://example.org', key: 'test' }, bind, unbind)
  const broken = async () => { throw new Error('internal details') }
  const after = new Preferences(file, { open: broken, seal: broken }, 'en')
  const raw = readFileSync(file, 'utf8')
  await after.load()
  assert.equal(after.publicSettings(false).hasKey, false)
  await assert.rejects(after.save({ lang: 'zh' }, bind, unbind), /could not be read/)
  await assert.rejects(after.save({ lang: 'zh', endpoint: 'https://example.org', key: 'changed' }, bind, unbind), /encryption unavailable/)
  assert.equal(readFileSync(file, 'utf8'), raw)
})
