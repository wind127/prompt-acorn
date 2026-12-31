import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { Library } from '../src/library'
import { pieces } from '../src/ui/text'

function open(t: TestContext) {
  const db = new Library(':memory:')
  t.after(() => db.close())
  return db
}

test('an exact earlier revision beats a newer mention in either the body or the history', (t) => {
  const db = open(t)
  const { id } = db.create('初稿')
  db.update(id, { body: '别猜负责人' })
  db.update(id, { body: '把“别猜负责人”作为提示词的一部分' })
  db.update(id, { body: '新版偶尔也会提到别猜负责人，但重点已经变了' })
  const other = db.create('别猜负责人，只写明示的姓名')
  for (const body of ['最新的备注也包括“别猜负责人”', '新版只写已分配的任务']) {
    db.update(id, { body })
    const saved = db.backup()
    const [best, second] = db.list('别猜负责人')
    assert.equal(best.id, id)
    assert.equal(best.source, 'history')
    assert.equal(best.snippet, '别猜负责人')
    assert.equal(best.body, body)
    assert.equal(second.id, other.id)
    assert.equal(db.backup(), saved)
  }
})

test('ties prefer live fields, then the newest revision, without merging cards', (t) => {
  const db = open(t)
  const { id } = db.create('Notes')
  db.update(id, { body: 'Trace X' })
  db.update(id, { body: 'Trace Y' })
  db.update(id, { body: 'Trace Z' })
  assert.equal(db.list('trace')[0].source, 'body')
  db.update(id, { body: 'Latest' })
  assert.equal(db.list('trace')[0].snippet, 'Trace Z')
  db.update(id, { tags: ['Trace'] })
  assert.equal(db.list('trace')[0].source, 'tags')
  db.create('Trace')
  assert.equal(db.list('trace').length, 2)
  const copy = new Library(':memory:')
  t.after(() => copy.close())
  copy.restore(db.backup())
  assert.deepEqual(copy.list('trace'), db.list('trace'))
})

test('search highlights the same normalized whitespace as storage while preserving the source', (t) => {
  const db = open(t)
  const body = 'Keep\t  lines\nintact and KEEP  LINES intact'
  const q = ' keep    lines\tintact '
  const { id } = db.create('Draft')
  db.update(id, { body })
  const [hit] = db.list(q)
  assert.equal(hit.source, 'body')
  assert.deepEqual(pieces(hit.snippet, q), ['', 'Keep lines intact', ' and ', 'KEEP LINES intact', ''])
  const parts = pieces(body, q)
  assert.deepEqual(parts, ['', 'Keep\t  lines\nintact', ' and ', 'KEEP  LINES intact', ''])
  assert.equal(parts.join(''), body)
})

test('live and historical fields count Unicode characters consistently when ranking prefixes', (t) => {
  const db = open(t)
  const { id } = db.create('Notes')
  db.update(id, { body: '待办🌱🌱' })
  db.update(id, { body: '待办和日期' })
  db.update(id, { body: '待办负责人' })
  const [hit] = db.list('待办')
  assert.equal(hit.source, 'history')
  assert.equal(hit.snippet, '待办🌱🌱')
  db.update(id, { body: '待办复核' })
  assert.equal(db.list('待办')[0].source, 'body')
})

test('snippet and highlights use original offsets when lowercasing expands a character', (t) => {
  const db = open(t)
  const { id } = db.create('Notes')
  db.update(id, { body: 'İ'.repeat(90) + '🌱Find Me' + '🌱'.repeat(60) })
  const [hit] = db.list('find me')
  assert.ok(hit.snippet.includes('🌱Find Me🌱'))
  assert.ok(!/[\ud800-\udfff]/u.test(hit.snippet))
  assert.deepEqual(pieces('İzmir 🌱İzmir', 'i\u0307zmir'), ['', 'İzmir', ' 🌱', 'İzmir', ''])
  assert.deepEqual(pieces('İzmir', 'i'), ['', 'İ', 'zm', 'i', 'r'])
  assert.deepEqual(pieces('İzmir', '\u0307'), ['', 'İ', 'zmir'])
})
