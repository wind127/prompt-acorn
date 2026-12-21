import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fill, tokens, splitTags, pieces } from '../src/ui/text'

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
