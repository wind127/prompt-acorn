import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fill, tokens, splitTags, pieces } from '../src/ui/text'
import { connectionFor, identify, needsKey, providers } from '../src/ui/providers'

test('AI presets fill service addresses, leaving local model selection to the installed service', () => {
  const empty = { endpoint: '', model: '' }
  assert.equal(identify(empty), 'none')
  for (const id of Object.keys(providers) as (keyof typeof providers)[]) {
    const next = connectionFor(id, empty)
    assert.equal(identify(next), id)
    assert.equal(needsKey(id), next.endpoint.startsWith('https://'))
    assert.equal(Boolean(next.model), needsKey(id))
    assert.deepEqual(connectionFor('none', next), empty)
    assert.deepEqual(connectionFor('custom', next), empty)
  }
})

test('reopening a preset or custom service preserves its exact address and chosen model', () => {
  const own = { endpoint: 'https://example.com/tenant/v1', model: 'my-model' }
  const known = { endpoint: 'https://api.openai.com/v1/chat/completions/', model: 'my-model' }
  assert.equal(identify(known), 'openai')
  assert.equal(identify(own), 'custom')
  assert.deepEqual(connectionFor('custom', own), own)
  assert.deepEqual(connectionFor('openai', known), known)
  assert.equal(identify({ ...known, endpoint: 'https://api.openai.com.example.com/v1' }), 'custom')
})

test('template substitution is literal and non-recursive, including multiline text', () => {
  const p = '{{会议记录}}\n{{会议记录}}\n{{date}}'
  const record = '{{date}}\n$1 $& \\quoted'
  assert.deepEqual(tokens(p), ['会议记录', 'date'])
  assert.equal(fill(p, { 会议记录: record, date: 'today' }), record + '\n' + record + '\ntoday')
  assert.equal(fill(p, {}), p)
})
test('user fields cannot accidentally resolve inherited keys', () => {
  assert.equal(fill('{{constructor}} {{__proto__}}', {}), '{{constructor}} {{__proto__}}')
  assert.equal(fill('{{__proto__}}', { ['__proto__']: 'abc' }), 'abc')
})
test('search highlights quoted metacharacters as literal text', () => {
  assert.deepEqual(pieces('foo [.*] abc', '[.*]'), ['foo ', '[.*]', ' abc'])
  assert.deepEqual(pieces('aB AB', 'ab'), ['', 'aB', ' ', 'AB', ''])
  assert.deepEqual(splitTags(' AI,  研究，AI， '), ['AI', '研究'])
})
