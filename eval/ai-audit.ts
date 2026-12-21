/** Recount committed results offline, with no model, settings or credentials. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { trials, renderTrial, usableSlots } from './ai-trials'
import { modelMessages, validateSuggestion } from '../src/ai'

const release = modelMessages(trials[0].request)[0].content
let previous = new Map<number, string>()
let fourthPass = ''

// Diagnostic only. These literal checks for the new set were specified before
// reading its outputs. A match does not prove that a number was used correctly.
const facts: Record<number, RegExp[]> = {
  61: [/2023/, /1978/],
  62: [/2022/, /2024/, /90/, /72/, /30/, /48/],
  63: [/12|十二/, /6|六/, /旧礼堂/],
  66: [/\b47\b/, /\b(one|1)\b/i],
  67: [/22[:：]30/, /5[:：]30/, /6[:：]15/, /周三|星期三/],
  69: [/7\s*(?:小时|时|h|[:：])\s*45|7\.75/, /4\s*(?:小时|时|h|[:：])\s*15|4\.25/, /12|十二/],
  71: [/27/, /49/, /76/],
  73: [/13/, /120/],
  74: [/\b30\b/, /\b61\b/, /\b62\b/],
  75: [/30/, /26/, /34/],
}
const ideaFacts: Record<number, RegExp[]> = {
  81: [/唐宁/],
  82: [/Maple/i, /Ash/i, /240/, /300/, /500/, /750/],
  84: [/Sol/, /Finding time together was the hardest part\./],
  85: [/排练厅/, /前台/, /^(?![\s\S]*松树)/],
  87: [/25|二十五/, /7|七/],
  88: [/042/, /009/],
  89: [/12[:：]10/, /12[:：]15/, /12[:：]18/],
  91: [/B17/],
  92: [/0\.025/],
  93: [/75\s*[%％]|0\.75/],
}

for (const file of ['ai-dev-1', 'ai-dev-2', 'ai-dev-3', 'ai-dev-4', 'ai-holdout', 'ai-fresh', 'ai-ideas']) {
  const data = JSON.parse(readFileSync('eval/' + file + '.json', 'utf8'))
  if (file === 'ai-dev-4') fourthPass = data.rules
  if (file === 'ai-fresh') assert.equal(data.rules, fourthPass)
  if (['ai-dev-3', 'ai-holdout', 'ai-ideas'].includes(file)) assert.equal(data.rules, release)
  assert.equal(data.set, file.startsWith('ai-dev-') ? 'dev' : file.slice(3))
  const selected = trials.filter((c) => c.set === data.set)
  assert.equal(data.rows.length, selected.length)
  const totals = { win: 0, tie: 0, loss: 0, invalid: 0 }
  const scores = new Map<number, string>()
  let kept = 0,
    unchanged = 0
  for (const [i, t] of selected.entries()) {
    const r = data.rows[i]
    assert.equal(r.id, t.id)
    assert.equal(r.task, t.request.text)
    assert.equal(r.locked, t.request.locked)
    assert.equal(r.sample, t.sample)
    assert.equal(r.check, t.check)
    assert.equal(r.area, t.area)
    assert(['A', 'B'].includes(r.arm))
    assert(['A', 'B', 'tie'].includes(r.winner))
    assert(r.reason && r.suggestion && r.A && r.B)
    if (r.suggestion === t.request.text) unchanged++
    let valid = false
    try {
      validateSuggestion(t.request, r.suggestion)
      kept++
      valid = usableSlots(t, r.suggestion)
    } catch {
      /* dropped a lock or variable */
    }
    if ('goal' in t.request) {
      assert.equal(r.goal, t.request.goal)
      assert.equal(r.inputs.original, renderTrial(t))
      assert.equal(r.inputs.edited, renderTrial(t, valid ? r.suggestion : undefined))
    }
    const score = !valid ? 'invalid' : r.winner === 'tie' ? 'tie' : r.winner === r.arm ? 'win' : 'loss'
    assert.equal(r.score, score)
    totals[score]++
    scores.set(r.id, score)
  }
  assert.deepEqual(totals, data.counts)
  const resolved = [...previous.keys()].filter(
    (id) => ['loss', 'invalid'].includes(previous.get(id)!) && ['win', 'tie'].includes(scores.get(id)!)
  )
  const regressed = [...previous.keys()].filter(
    (id) => ['win', 'tie'].includes(previous.get(id)!) && ['loss', 'invalid'].includes(scores.get(id)!)
  )
  console.log(file, { ...totals, kept, unchanged })
  if (data.set === 'dev' && previous.size) console.log({ resolved, regressed })
  if (data.set !== 'dev') {
    console.log('Holdout target met:', totals.win >= 12 && totals.loss + totals.invalid <= 2 && kept === 20)
  }
  if (data.set === 'fresh' || data.set === 'ideas') {
    const checks = data.set === 'ideas' ? ideaFacts : facts
    for (const edited of [false, true]) {
      const missing: number[] = []
      for (const r of data.rows) {
        const arm = edited ? r.arm : r.arm === 'A' ? 'B' : 'A'
        if (checks[r.id]?.some((pattern) => !pattern.test(r[arm]))) missing.push(r.id)
      }
      console.log(edited ? 'Edited' : 'Original', { checked: Object.keys(checks).length, missing })
    }
  }
  previous = scores
}
