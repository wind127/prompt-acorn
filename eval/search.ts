/**
 * Synthetic retrieval benchmark. npm run bench prints the results without
 * changing the committed report. Use npm run bench -- --save to refresh it.
 */
import { strict as assert } from 'node:assert'
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { cpus, release, tmpdir } from 'node:os'
import { join } from 'node:path'
import { Library, type Entry } from '../src/library'

// The identifiers and edit timestamps are never part of a query. For each field,
// ten Chinese and ten English fragments identify one intended prompt.
const queries = {
  title: [
    '读者来信', '需求拆分', '采购清单', '署名检查', '语气对齐', '条件推理', '发布文案', '标注规范', '目录大纲', '晨会记录',
    'Scope review', 'Data map', 'Setup guide', 'Story arc', 'Offer letter', 'Fact check', 'Book notes', 'Budget brief', 'Voice guide', 'Roadmap risks',
  ],
  body: [
    '不要假设', '保留书名号', '明确取舍', '使用公制', '保留语气词', '给出算例', '按城市', '标出年份', '最多三项', '仅列变化',
    'Use short verbs', 'Keep line breaks', 'Quote sources', 'Compare arrivals', 'Retain labels',
    'Rank by urgency', 'Mention fees', 'Use metric units', 'Keep footnotes', 'Check spelling',
  ],
  original: [
    '别猜', '保留行号', '不要杜撰', '核实来源', '记得换算', '别加开场白', '不写套话', '对照原句', '提取门牌号', '说人话',
    'No hype', 'Keep the jokes', 'Never guess', 'Call out gaps', 'Show both dates',
    'Retain all names', 'Cite page numbers', 'Drop filler words', 'Skip the intro', 'Explain the tradeoff',
  ],
  history: [
    '简体中文', '用括号', '保留词序', '区分大小写', '检查币种', '删掉重复', '中立表达', '以问句结尾', '不改动代码', '先讲结论',
    'Ask one question', 'Cite the URL', 'No acronyms', 'Remove adverbs', 'Group by month',
    'Include drawbacks', 'Use short lines', 'Start with impact', 'Match tense', 'Flag assumptions',
  ],
  metadata: [
    '客服话术', '摘要模板', '开发测试', '回访', '体验优化', '个人财务', '故事人物', '内容选题', '合同审查', '知识整理',
    'Drafts', 'Planning', 'Reviews', 'Interviewing', 'Sales', 'Weekly', 'Recipes', 'Legal', 'Learning', 'Marketing',
  ],
}

type Kind = keyof typeof queries
type Task = { kind: Kind; id: string; q: string }
const kinds = Object.keys(queries) as Kind[]

function card(index: number, title: string, body: string): Entry {
  const created = Date.UTC(2026, 0, 1) + index * 60_000
  return {
    id: String(index), title, body, original: body, tags: [], group: '', starred: false,
    created, updated: created + 30_000, versions: [],
  }
}

function fixture() {
  const cards: Entry[] = []
  const tasks: Task[] = []
  for (const kind of kinds) {
    for (const [i, phrase] of queries[kind].entries()) {
      const zh = i < 10
      const action = zh ? '整理 {{材料}}，并列出需要确认的内容。' : 'Summarize {{input}} and list the open questions.'
      const item = card(cards.length, zh ? '文本助手' : 'Editorial assistant', action)
      const extra = zh ? '。' : '. '
      const line = i % 2 ? phrase + extra + action : action + extra + phrase
      switch (kind) {
        case 'title': item.title = phrase; break
        case 'body': item.body = line; break
        case 'original':
          item.original = phrase === '别猜' ? '把会议记录变成待办，别猜负责人' : line
          break
        case 'history':
          item.versions.push({ at: item.created + 1_000, body: line })
          break
        case 'metadata':
          if (i % 2) item.group = phrase
          else item.tags = [phrase]
          break
      }
      if (kind === 'body' || kind === 'original' || kind === 'history') {
        item.versions.push({ at: item.created, body: item.original })
      }
      cards.push(item)
      tasks.push({ kind, id: item.id, q: phrase.toLowerCase() })
    }
  }
  // More recent, longer prompts share the literal phrase in an example.
  // There are 0–5 distractors per target. Recency alone will mis-rank some.
  for (const [i, task] of tasks.entries()) {
    const zh = i % 20 < 10
    for (let j = 0; j < i % 6; j++) {
      const note = zh
        ? '回顾这批用户访谈，分析用户反馈中的情感倾向和提及次数。访谈中有人提到「' + task.q + '」，仅作举例。请列出三个改进方向。'
        : 'Review the feedback in these transcripts. List the most common questions, including any comments about “' + task.q + '”. Give three possible improvements.'
      cards.push(card(cards.length, zh ? '用户调研' : 'Survey analysis', note))
    }
  }
  const topics = ['design', 'handoff', 'launch', 'performance', 'accessibility', 'usability', 'quality']
  const subjects = ['体验', '设计', '规划', '交接', '上线', '性能', '质量', '成本', '团队']
  while (cards.length < 10_000) {
    const i = cards.length
    const zh = i % 2 === 0
    const subject = zh ? subjects[i % subjects.length] : topics[i % topics.length]
    const title = zh ? subject + '报告' : subject + ' report'
    const body = zh
      ? '请根据 {{材料}} 生成一份' + title + '，概括主要变化和已知风险。每项注明证据，按优先级排序。补充项目编号 ' + i + '。'
      : 'Read {{input}}. Draft a ' + title + ' with milestones, unresolved issues and follow-ups. Include evidence and priority for each item in project ' + i + '.'
    const item = card(i, title, body)
    item.tags = [zh ? '常用' : 'Work', subject!]
    item.group = zh ? '项目' : 'Projects'
    if (i % 3 === 0) {
      item.original = zh ? '列一下' + subject + '的风险' : 'Summarize ' + subject + ' risks'
      item.versions.push({ at: item.created, body: item.original })
    }
    cards.push(item)
  }
  return { cards, tasks }
}

function report(rows: { task: Task; rank: number; count: number }[]) {
  const byField = Object.fromEntries(kinds.map(kind => {
    const subset = rows.filter(r => r.task.kind === kind)
    return [kind, {
      cases: subset.length,
      top3: subset.filter(r => r.rank > 0 && r.rank <= 3).length,
      notFound: subset.filter(r => r.rank === 0).length,
    }]
  }))
  return {
    top1: rows.filter(r => r.rank === 1).length,
    top3: rows.filter(r => r.rank > 0 && r.rank <= 3).length,
    unrelatedInFirstThree: rows.reduce((n, r) => n + Math.min(r.count, 3) - Number(r.rank > 0 && r.rank <= 3), 0),
    notFound: rows.filter(r => r.rank === 0).length,
    byField,
  }
}

function measure(cards: Entry[], tasks: Task[]) {
  const dir = mkdtempSync(join(tmpdir(), 'acorn-bench-'))
  const path = join(dir, 'bench.db')
  const lib = new Library(path)
  try {
    assert.equal(lib.restore(JSON.stringify({ format: 'PromptAcorn', version: 1, entries: cards })), 10_000)
    // Measure the same API as the app, excluding Electron IPC and list rendering.
    const timing: number[] = []
    const recent = []
    const ranked = []
    for (const task of tasks) {
      const start = performance.now()
      const hits = lib.list(task.q)
      timing.push(performance.now() - start)
      const row = () => ({ task, count: hits.length, rank: hits.findIndex(hit => hit.id === task.id) + 1 })
      ranked.push(row())
      hits.sort((a, b) => b.updated - a.updated)
      recent.push(row())
    }
    timing.sort((a, b) => a - b)
    const percentile = (p: number) => +timing[Math.ceil(timing.length * p) - 1]!.toFixed(2)
    return {
      ms: { p50: percentile(0.5), p95: percentile(0.95), max: percentile(1) },
      mostRecentFirst: report(recent),
      ranked: report(ranked),
    }
  } finally {
    lib.close()
    unlinkSync(path)
    rmdirSync(dir)
  }
}

const { cards, tasks } = fixture()
assert.equal(tasks.length, 100)
const currentOnly = cards.map(card => ({
  ...card, original: card.body, group: '', tags: [], versions: [],
}))
const results = {
  date: new Date().toISOString().slice(0, 10),
  platform: process.platform + ' ' + process.arch + ' ' + release(),
  cpu: cpus()[0]?.model.trim(), node: process.version, sqlite: process.versions.sqlite,
  prompts: cards.length, previousVersions: cards.reduce((n, card) => n + card.versions.length, 0),
  queries: tasks.length,
  titleAndBody: measure(currentOnly, tasks),
  fullLibrary: measure(cards, tasks),
}
const output = JSON.stringify(results, null, 2)
console.log(output)
if (process.argv.includes('--save')) writeFileSync('eval/search-results.json', output + '\n')
assert.ok(results.fullLibrary.ranked.top3 >= 95, 'Recall@3 below 95%')
assert.ok(results.fullLibrary.ms.p95 <= 150, 'Search p95 over 150 ms')
