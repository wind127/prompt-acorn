import test from 'node:test'
import assert from 'node:assert/strict'
import { startupLanguage } from '../src/language'

test('early startup errors respect the saved language even when the system language differs', () => {
  assert.equal(startupLanguage('zh-CN', () => '{"lang":"en","ai":"opaque"}'), 'en')
  assert.equal(startupLanguage('en-US', () => '{"lang":"zh","ai":"opaque"}'), 'zh')
})

test('startup uses the system language if preferences are missing, corrupt or unsupported', () => {
  const missing = () => { throw new Error('missing file') }
  for (const read of [undefined, missing, () => '{', () => '{}', () => '{"lang":"fr"}']) {
    assert.equal(startupLanguage('zh-TW', read), 'zh')
    assert.equal(startupLanguage('en-GB', read), 'en')
  }
})
