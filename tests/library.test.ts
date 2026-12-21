import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { Library } from '../src/library'

function temporaryFile(t: import('node:test').TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'prompt-acorn-test-'))
  const path = join(dir, 'library.db')
  t.after(() => { unlinkSync(path); rmdirSync(dir) })
  return path
}

test('verbatim drafts survive a restart and title suggestions respect Unicode', t => {
  const path = temporaryFile(t)
  const db = new Library(path)
  const draft = db.create('  别猜负责人。不会分组也行\r\n  {{会议记录}}\n')
  assert.equal(draft.title, '别猜负责人')
  assert.equal(draft.original, '  别猜负责人。不会分组也行\r\n  {{会议记录}}\n')
  assert.equal(draft.body, draft.original)
  assert.equal(draft.group, '')
  assert.deepEqual(draft.versions, [])
  assert.equal(db.create('🌲'.repeat(200)).title.includes('\ufffd'), false)
  db.close()
  const reopened = new Library(path)
  try {
    assert.deepEqual(reopened.get(draft.id), draft)
    assert.equal(reopened.list().length, 2)
  } finally {
    reopened.close()
  }
})

test('changing metadata leaves history alone, restoring a version remains undoable', t => {
  const db = new Library(':memory:')
  t.after(() => db.close())
  const draft = db.create('别猜负责人')
  const meta = db.update(draft.id, { group: '  办公  ', tags: ['AI', 'ai', ' 模板 '], starred: true })
  assert.deepEqual(meta.tags, ['AI', '模板'])
  assert.equal(meta.group, '办公')
  assert.deepEqual(meta.versions, [])
  const v2 = db.update(draft.id, { title: '简报', body: '请标明材料出处' })
  assert.deepEqual(db.update(draft.id, { body: v2.body }), v2)
  const v3 = db.update(draft.id, { body: '把 {{会议记录}} 变成待办' })
  assert.deepEqual(v3.versions.map(v => v.body), [v2.body, draft.body])
  const restored = db.update(draft.id, { body: v3.versions[1]!.body })
  assert.equal(restored.body, draft.body)
  assert.equal(restored.original, draft.original)
  assert.equal(restored.versions[0]!.body, v3.body)
  assert.equal(restored.starred, true)
})

test('search covers literals, two-character fragments, edited titles, old revisions and tags', t => {
  const db = new Library(':memory:')
  t.after(() => db.close())
  const { id } = db.create('别猜负责人')
  db.update(id, { title: 'Workflows', body: '100%_! "quoted" + prior\n  prompt', group: 'Office', tags: ['Meetings'] })
  db.update(id, { body: 'Tell 🌿 me ' + 'hello '.repeat(60) + '{{会议记录}}' })
  for (const [q, source] of [['别猜','original'], ['work','title'], ['会议记录','body'],
    ['100%_! "quoted"','history'], ['prior PROMPT', 'history'], ['meetings','tags'], ['office','group']] as const) {
    const hits = db.list(q)
    assert.equal(hits.length, 1, q)
    const first = hits[0]!
    assert.equal(first.source, source, q)
    assert.ok(first.snippet.toLowerCase().includes(q.toLowerCase()))
    assert.equal('versions' in first, false)
  }
  assert.equal(db.list('  ')[0]!.snippet, '')
  assert.deepEqual(db.list("x' OR 1=1 --"), [])
  assert.deepEqual(db.list('_never%'), [])
  assert.deepEqual(db.list('office meetings'), [])
  db.remove(id)
  assert.deepEqual(db.list('别猜'), [])
  assert.deepEqual(db.list('quoted'), [])
  assert.throws(() => db.get(id))
})

test('import is atomic, lossless, idempotent and handles edits on either side', t => {
  const a = new Library(':memory:')
  const b = new Library(':memory:')
  t.after(() => { a.close(); b.close() })
  const one = a.create('1. Preserve {{variable}}')
  const two = a.create('第二条')
  a.update(one.id, { body: '第一条', tags: ['green'], group: '🌿' })
  assert.equal(b.restore(a.backup()), 2)
  assert.deepEqual(JSON.parse(b.backup()), JSON.parse(a.backup()))
  assert.equal(b.restore(a.backup()), 0)
  b.update(two.id, { body: 'local edit' })
  a.update(two.id, { body: 'remote edit' })
  assert.equal(b.restore(a.backup()), 1)
  assert.equal(b.restore(a.backup()), 0)
  assert.equal(b.list('remote edit').length, 1)
  assert.equal(b.get(two.id).body, 'local edit')
  assert.equal(b.list().length, 3)
  const before = b.backup()
  a.create('foreign entry')
  const malformed = JSON.parse(a.backup())
  malformed.entries.push({ ...one, versions: [{ body: 5, at: 0 }] })
  assert.throws(() => b.restore(JSON.stringify(malformed)))
  assert.throws(() => b.restore(JSON.stringify({ ...malformed, version: 55, entries: [] })))
  assert.throws(() => b.restore('null'))
  assert.throws(() => b.restore('oops'))
  assert.equal(b.backup(), before)
})

test('Markdown handles embedded fences and prevents active HTML in exported headings', t => {
  const db = new Library(':memory:')
  t.after(() => db.close())
  const text = '```js\nconst x = 0\n```\n<script>hello()</script>'
  const { id } = db.create(text)
  db.update(id, { title: '<img src="https://example.com">', body: 'Now {{input}}', tags: ['![tag](remote)'] })
  const md = db.markdown()
  assert.ok(md.includes(text))
  assert.ok(md.includes('````'))
  assert.ok(md.includes('Now {{input}}'))
  assert.ok(!md.includes('<img'))
  assert.ok(!md.includes('![tag](remote)'))
})

test('invalid mutation inputs cannot overwrite drafts', t => {
  const db = new Library(':memory:')
  t.after(() => db.close())
  assert.throws(() => db.create(' \n '))
  assert.throws(() => db.create('discard\u0000after'))
  const draft = db.create('Original')
  for (const patch of [{ tags: [false] }, { starred: 1 }, { body: '' }, { original: 'overwrite' }, { title: null }]) {
    assert.throws(() => db.update(draft.id, patch as never))
  }
  assert.deepEqual(db.get(draft.id), draft)
})

test('specific matches outrank recent incidental mentions', t => {
  const db = new Library(':memory:')
  t.after(() => db.close())
  const keep = db.create('交接时别猜负责人')
  db.update(keep.id, { title: '开会', body: '列出已确认事项' })
  for (let i = 0; i < 5; i++) {
    db.create('整理今天的团队访谈。访谈中有人提到「别猜」，仅作举例。请列出改进方向。')
  }
  assert.equal(db.list('别猜')[0]!.id, keep.id)
  assert.equal(db.list('别猜').length, 6)
  const exact = db.create('别猜')
  assert.equal(db.list('别猜')[0]!.id, exact.id)
})

test('a generated title still attributes a remembered phrase to the original draft', t => {
  const db = new Library(':memory:')
  t.after(() => db.close())
  const draft = db.create('把会议记录变成待办，别猜负责人。\n用表格。')
  db.update(draft.id, { body: '整理 {{会议记录}}。仅填写明确的姓名。' })
  assert.equal(db.list('别猜')[0]!.source, 'original')
  db.update(draft.id, { title: '别猜' })
  assert.equal(db.list('别猜')[0]!.source, 'title')
})

test('newer database schemas are rejected without modification', t => {
  const path = temporaryFile(t)
  const raw = new DatabaseSync(path)
  raw.exec('PRAGMA user_version=99')
  raw.close()
  assert.throws(() => new Library(path))
  const check = new DatabaseSync(path)
  assert.equal(check.prepare('PRAGMA user_version').get()!.user_version, 99)
  check.close()
})

test('a committed edit survives an abrupt writer exit with an open WAL', t => {
  const path = temporaryFile(t)
  const child = spawnSync(process.execPath, ['--import', 'tsx', '-e', `
    const { Library } = require('./src/library.ts')
    const db = new Library(process.argv[1])
    const entry = db.create('记住原话')
    db.update(entry.id, { body: '已保存的正文' })
    process.kill(process.pid, 'SIGKILL')
  `, path], { encoding: 'utf8', windowsHide: true, timeout: 15_000 })
  assert.ifError(child.error)
  assert.notEqual(child.status, 0)
  const reopened = new Library(path)
  try {
    const [hit] = reopened.list('记住原话')
    assert.ok(hit, child.stderr)
    assert.equal(hit.body, '已保存的正文')
    assert.equal(reopened.get(hit.id).versions[0]!.body, '记住原话')
  } finally {
    reopened.close()
  }
})

test('a failed write leaves both the current prompt and its revision list intact', t => {
  const path = temporaryFile(t)
  const db = new Library(path)
  try {
    const original = db.create('saved')
    const other = new DatabaseSync(path)
    other.exec("CREATE TRIGGER fail_write BEFORE UPDATE ON cards BEGIN SELECT RAISE(ABORT, 'write failure'); END")
    other.close()
    assert.throws(() => db.update(original.id, { body: 'unsaved' }), /write failure/)
    assert.deepEqual(db.get(original.id), original)
  } finally {
    db.close()
  }
})
