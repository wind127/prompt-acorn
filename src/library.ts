import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

type Revision = { body: string; at: number }
type Current = {
  id: string
  title: string
  original: string
  body: string
  group: string
  tags: string[]
  starred: boolean
  created: number
  updated: number
}
export type Entry = Current & { versions: Revision[] }
export type Hit = Current & {
  source: 'title' | 'body' | 'original' | 'history' | 'tags' | 'group' | ''
  snippet: string
}

type Patch = Partial<Pick<Current, 'title' | 'body' | 'group' | 'tags' | 'starred'>>

function check(condition: unknown, message = 'Invalid library data'): asserts condition {
  if (!condition) throw new Error(message)
}

function text(value: unknown, allowEmpty = false): asserts value is string {
  // SQLite text cannot round-trip NUL or unmatched UTF-16 surrogate code units.
  check(typeof value === 'string' && !/[\0\ud800-\udfff]/u.test(value) && (allowEmpty || value.trim().length))
}

function timestamp(value: unknown): asserts value is number {
  check(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 8640000000000000)
}

function validatePatch(patch: Patch) {
  check(patch && typeof patch === 'object' && !Array.isArray(patch))
  check(Object.keys(patch).every(k => ['title', 'body', 'tags', 'group', 'starred'].includes(k)))
  if ('title' in patch) text(patch.title, true)
  if ('body' in patch) text(patch.body)
  if ('group' in patch) text(patch.group, true)
  if ('tags' in patch) {
    check(Array.isArray(patch.tags))
    for (const tag of patch.tags) text(tag, true)
  }
  if ('starred' in patch) check(typeof patch.starred === 'boolean')
}

function parseEntry(raw: Entry): Entry {
  check(raw && typeof raw === 'object')
  const { id, title, original, body, group, tags, starred, created, updated, versions } = raw
  text(id)
  text(original)
  validatePatch({ title, body, group, tags, starred })
  timestamp(created)
  timestamp(updated)
  check(created <= updated && Array.isArray(versions))
  const history = versions.map(v => {
    check(v && typeof v === 'object')
    text(v.body)
    timestamp(v.at)
    check(v.at >= created && v.at <= updated)
    return { body: v.body, at: v.at }
  })
  return { id, title, original, body, group, tags, starred, created, updated, versions: history }
}

function automaticTitle(body: string) {
  const first = body.trim().split(/[\r\n。！？!?]|\.\s/, 1)[0] || body.trim()
  return Array.from(first.slice(0, 96)).slice(0, 48).join('').trimEnd()
}

function compact(s: string) {
  return s.replace(/\s+/gu, ' ').trim()
}

function folded(s: string) {
  return compact(s).toLowerCase()
}

function fields(entry: Current): [Hit['source'], string][] {
  return [
    ['title', entry.title], ['body', entry.body], ['original', entry.original],
    ...entry.tags.map((tag): ['tags', string] => ['tags', tag]), ['group', entry.group],
  ]
}

function match(value: string, needle: string, source: Hit['source']) {
  const line = compact(value)
  const lower = line.toLowerCase()
  const start = lower.indexOf(needle)
  if (start === -1) return
  // Prefer a complete phrase, then a prefix. A shorter field is stronger
  // evidence than an incidental mention in a long paragraph.
  const score = (lower === needle ? 2 : start === 0 ? 1 : 0) + needle.length / lower.length
  let left = start < 50 ? 0 : start - 36
  let right = Math.min(line.length, start + needle.length + 64)
  if (/[\udc00-\udfff]/.test(line.charAt(left))) left--
  if (/[\udc00-\udfff]/.test(line.charAt(right))) right++
  const snippet = (left ? '…' : '') + line.slice(left, right) + (right < line.length ? '…' : '')
  return { source, snippet, score }
}

function markdownText(s: string) {
  return compact(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/[\\`*_{}\[\]()#+.!|~-]/g, '\\$&')
}

function fenced(s: string) {
  let width = 3
  for (const ticks of s.matchAll(/`+/g)) width = Math.max(width, ticks[0].length + 1)
  const fence = '`'.repeat(width)
  return [fence, s, fence].join('\n')
}

export class Library {
  private readonly db: DatabaseSync

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    try {
      const schema = this.db.prepare('PRAGMA user_version').get()!.user_version
      check(schema === 0 || schema === 1, 'This library needs a newer version of PromptAcorn')
      this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL')
      if (schema === 0) {
        this.transaction(() => this.db.exec(`
          CREATE TABLE cards (
            id TEXT PRIMARY KEY, updated INTEGER NOT NULL, doc TEXT NOT NULL, terms TEXT NOT NULL
          ) STRICT;
          CREATE INDEX newest ON cards(updated);
          CREATE TABLE revisions (
            card TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
            body TEXT NOT NULL, at INTEGER NOT NULL, terms TEXT NOT NULL
          ) STRICT;
          CREATE INDEX by_card ON revisions(card);
          PRAGMA user_version=1;
        `))
      }
    } catch (error) {
      this.db.close()
      throw error
    }
  }

  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private write(current: Current) {
    // Newlines separate fields so a substring never straddles two unrelated tags.
    const terms = fields(current).map(([, value]) => folded(value)).join('\n')
    this.db.prepare(`
      INSERT INTO cards(id, updated, doc, terms) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET updated=excluded.updated, doc=excluded.doc, terms=excluded.terms
    `).run(current.id, current.updated, JSON.stringify(current), terms)
  }

  private archive(id: string, revision: Revision) {
    this.db.prepare('INSERT INTO revisions(card, body, at, terms) VALUES (?, ?, ?, ?)')
      .run(id, revision.body, revision.at, folded(revision.body))
  }

  create(body: string): Entry {
    text(body)
    const now = Date.now()
    const card: Current = {
      id: randomUUID(), title: automaticTitle(body), original: body, body, group: '', tags: [],
      starred: false, created: now, updated: now,
    }
    this.write(card)
    return { ...card, versions: [] }
  }

  get(id: string): Entry {
    text(id)
    const row = this.db.prepare('SELECT doc FROM cards WHERE id=?').get(id)
    check(row, 'Prompt not found')
    const versions = this.db.prepare('SELECT body, at FROM revisions WHERE card=? ORDER BY rowid DESC').all(id)
      .map(({ body, at }) => ({ body: body as string, at: at as number }))
    return { ...JSON.parse(row.doc as string), versions }
  }

  update(id: string, patch: Patch): Entry {
    validatePatch(patch)
    return this.transaction(() => {
      const { versions, ...current } = this.get(id)
      const next = { ...current, ...patch }
      if (patch.title !== undefined) next.title = patch.title.trim() || automaticTitle(next.body)
      if (patch.group !== undefined) next.group = patch.group.trim()
      if (patch.tags) {
        const seen = new Set<string>()
        next.tags = patch.tags.map(t => t.trim()).filter(tag => {
          const key = folded(tag)
          if (!key || seen.has(key)) return false
          seen.add(key)
          return true
        })
      }
      if (JSON.stringify(current) === JSON.stringify(next)) return { ...current, versions }
      if (next.body !== current.body) {
        const revision = { body: current.body, at: current.updated }
        this.archive(id, revision)
        versions.unshift(revision)
      }
      next.updated = Math.max(current.updated + 1, Date.now())
      this.write(next)
      return { ...next, versions }
    })
  }

  remove(id: string) {
    text(id)
    this.db.prepare('DELETE FROM cards WHERE id=?').run(id)
  }

  list(query = ''): Hit[] {
    text(query, true)
    const needle = folded(query)
    const sql = needle ? `
      WHERE instr(terms, ?) > 0 OR id IN (SELECT card FROM revisions WHERE instr(terms, ?) > 0)
    ` : ''
    const matches = this.db.prepare('SELECT doc FROM cards ' + sql + ' ORDER BY updated DESC, rowid DESC')
      .all(...(needle ? [needle, needle] : []))
    if (!needle) return matches.map(({ doc }) => ({ ...JSON.parse(doc as string), source: '', snippet: '' }))
    const history = this.db.prepare(`
      SELECT body FROM revisions WHERE card=? AND instr(terms, ?) > 0 ORDER BY rowid DESC LIMIT 1
    `)
    const ranked = matches.map(({ doc }) => {
      const card = JSON.parse(doc as string) as Current
      let best
      for (const [source, value] of fields(card)) {
        const candidate = match(value, needle, source)
        if (candidate && (!best || candidate.score > best.score)) best = candidate
      }
      if (!best) {
        const value = history.get(card.id, needle)!.body as string
        best = match(value, needle, 'history')!
      } else if (best.source === 'title' && card.body !== card.original && card.title === automaticTitle(card.original)) {
        // The generated title quotes the original. Show where the phrase came from.
        best.source = 'original'
      }
      return { hit: { ...card, source: best.source, snippet: best.snippet }, score: best.score }
    })
    // Stable sort preserves the recency ordering for equally specific hits.
    return ranked.sort((a, b) => b.score - a.score).map(r => r.hit)
  }

  private all(): Entry[] {
    const cards = this.db.prepare('SELECT doc FROM cards ORDER BY updated DESC, rowid DESC').all()
    const entries = new Map<string, Entry>()
    for (const { doc } of cards) {
      const card = JSON.parse(doc as string) as Current
      entries.set(card.id, { ...card, versions: [] })
    }
    const revisions = this.db.prepare('SELECT card, body, at FROM revisions ORDER BY rowid DESC')
    for (const { card, body, at } of revisions.iterate()) {
      entries.get(card as string)!.versions.push({ body: body as string, at: at as number })
    }
    return [...entries.values()]
  }

  backup(): string {
    return JSON.stringify({ format: 'PromptAcorn', version: 1, entries: this.all() }, null, 2)
  }

  restore(json: string): number {
    const data = JSON.parse(json)
    check(data?.format === 'PromptAcorn' && data.version === 1 && Array.isArray(data.entries), 'Invalid or unsupported backup')
    const incoming: Entry[] = data.entries.map(parseEntry)
    return this.transaction(() => {
      // Keep both sides of a conflict. A re-import must recognize the copy under its new ID.
      const ids = new Set<string>()
      const contents = new Set<string>()
      for (const { id, ...rest } of this.all()) {
        ids.add(id)
        contents.add(JSON.stringify(rest))
      }
      let count = 0
      for (const { id, ...rest } of incoming.reverse()) {
        const key = JSON.stringify(rest)
        if (ids.has(id) && contents.has(key)) continue
        const newID = ids.has(id) ? randomUUID() : id
        const { versions, ...card } = rest
        this.write({ id: newID, ...card })
        for (const revision of versions.reverse()) this.archive(newID, revision)
        ids.add(newID)
        contents.add(key)
        count++
      }
      return count
    })
  }

  markdown(): string {
    const lines = ['# PromptAcorn', '']
    for (const card of this.all()) {
      const metadata = [card.group, ...card.tags].filter(Boolean).map(markdownText).join(' · ')
      lines.push('## ' + (card.starred ? '★ ' : '') + markdownText(card.title), '')
      if (metadata) lines.push(metadata, '')
      lines.push(fenced(card.body), '')
      if (card.body !== card.original) lines.push('### Original', '', fenced(card.original), '')
      for (const revision of card.versions) {
        lines.push('### ' + new Date(revision.at).toISOString(), '', fenced(revision.body), '')
      }
    }
    return lines.join('\n')
  }

  close() { this.db.close() }
}
