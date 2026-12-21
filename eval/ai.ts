/**
 * Optional benchmark using a signed-in Codex CLI. Never reads the desktop database
 * or API settings. Only the synthetic cases and evaluator instructions go to the model.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { trials, renderTrial, usableSlots, type Trial } from './ai-trials'
import { modelMessages, validateSuggestion } from '../src/ai'

type Answer = { id: number; output: string }
type Judgment = { id: number; winner: 'A' | 'B' | 'tie'; reason: string }

const set = process.argv[2]
const label = process.argv[3]
if (!['dev', 'holdout', 'fresh', 'ideas'].includes(set) || !label || !/^[A-Za-z0-9_-]+$/.test(label)) {
  throw Error('Usage: npx tsx eval/ai.ts <dev|holdout|fresh|ideas> <new-run-label>')
}
const dir = join(tmpdir(), 'PromptAcorn-eval', label)
mkdirSync(dir, { recursive: true })
const effort = 'low'
const rules = modelMessages(trials[0].request)[0].content
const supplied =
  set === 'ideas'
    ? ' Any request for a variable is already satisfied by the concrete input. Return the underlying task result, not a template.'
    : ''
const args = [
  'exec',
  '--ephemeral',
  '-s',
  'read-only',
  '--disable',
  'shell_tool',
  '--disable',
  'plugins',
  '--disable',
  'browser_use',
  '-c',
  'project_doc_max_bytes=0',
  '-c',
  'model_reasoning_effort=' + effort,
  '-c',
  'web_search=disabled',
  '--ignore-user-config',
  '--skip-git-repo-check',
  '-',
]
const modelNames = new Set<string>()

function session(prompt: string): Promise<string> {
  // No paths or untrusted inputs enter the command line. The batch goes through stdin.
  const win = process.platform === 'win32'
  const child = win
    ? spawn('cmd.exe', ['/d', '/c', 'codex.cmd', ...args], { cwd: dir, windowsHide: true })
    : spawn('codex', args, { cwd: dir })
  let text = '',
    log = ''
  child.stdout.setEncoding('utf8').on('data', (chunk) => {
    text += chunk
  })
  child.stderr.setEncoding('utf8').on('data', (chunk) => {
    log += chunk
  })
  return new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('close', (code) => {
      const model = log.match(/^model: ([\w.\-]+)/m)?.[1]
      if (code !== 0 || !model) {
        const category = /usage limit|quota|429|rate limit/i.test(log)
          ? 'usage limit'
          : /timeout|connection|network|stream disconnected/i.test(log)
            ? 'network unavailable'
            : /unauthorized|login|authenticat/i.test(log)
              ? 'check login'
              : 'check CLI version'
        return reject(Error('Codex CLI failed (' + code + '), ' + category + '.'))
      }
      modelNames.add(model)
      resolve(
        text
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/, '')
      )
    })
    child.stdin.end(prompt, 'utf8')
  })
}

async function batch<T extends { id: number }>(
  name: string,
  tasks: { id: number }[],
  instruction: string,
  valid: (x: T) => boolean
) {
  const file = join(dir, set + '-' + name + '.json')
  const prompt = [
    'Synthetic text tasks only. Use no tools. Each row is independent. Do not carry context across rows.',
    'Return only a JSON array, one result per id. Escape newlines inside strings. Respect each task language.',
    instruction,
    JSON.stringify(tasks),
  ].join('\n')
  let answers: T[]
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    if (prompt !== saved.prompt) throw Error('Run inputs changed. Use a new label.')
    saved.models.forEach((m: string) => modelNames.add(m))
    answers = saved.answers
  } else {
    console.log('Running', name, tasks.length)
    answers = JSON.parse(await session(prompt))
  }
  const index = new Map(answers.map((a) => [a.id, a]))
  if (answers.length !== tasks.length || !tasks.every((t) => index.has(t.id) && valid(index.get(t.id)!))) {
    throw Error('Invalid model output for ' + name)
  }
  if (!existsSync(file))
    writeFileSync(file, JSON.stringify({ prompt, models: [...modelNames], answers }), { flag: 'wx' })
  console.log('Ready', name)
  return index
}

function shuffle<T>(values: T[], seed: number) {
  const result = values.slice()
  for (let i = result.length - 1; i > 0; i--) {
    seed = (1664525 * seed + 1013904223) >>> 0
    const j = Math.floor(((i + 1) * seed) / 2 ** 32)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

const textPresent = (x: Answer) => typeof x.output === 'string' && !!x.output.trim()

async function evaluate(rows: Trial[], part: number) {
  const candidate = await batch<Answer>(
    'edit' + part,
    rows.map((t) => ({ id: t.id, ...JSON.parse(modelMessages(t.request)[1].content) })),
    'For each row return {"id":number,"output":string}. Apply these rules to the output string only. ' +
      rules,
    textPresent
  )
  // Each executor sees a mix of original and edited tasks, and never both versions of one task.
  const editedFirst = new Set(shuffle(rows, 723 + part).slice(0, rows.length / 2))
  const editedA = new Set(shuffle(rows, 1951 + part).slice(0, rows.length / 2))
  const edited = new Map<number, string>()
  for (const t of rows) {
    const suggestion = candidate.get(t.id)!.output
    try {
      const valid = validateSuggestion(t.request, suggestion)
      if (usableSlots(t, valid)) edited.set(t.id, valid)
    } catch {
      // Lock violations count as losses. No retry and no manual repair.
    }
  }
  const execute = (first: boolean) =>
    batch<Answer>(
      (first ? 'left' : 'right') + part,
      shuffle(rows, first ? 1023 : 756).map((t) => {
        return { id: t.id, task: renderTrial(t, editedFirst.has(t) === first ? edited.get(t.id) : undefined) }
      }),
      'Complete the task in each row. Return {"id":number,"output":string} for each. Use concise answers. Put the answer to each task inside its output string.' +
        supplied,
      textPresent
    )
  const [left, right] = await Promise.all([execute(true), execute(false)])
  const pairs = rows.map((t) => {
    const { id, request, sample, check } = t
    const [A, B] = editedA.has(t) === editedFirst.has(t) ? [left, right] : [right, left]
    const goal = 'goal' in request ? request.goal : undefined
    return { id, task: request.text, goal, sample, check, A: A.get(id)!.output, B: B.get(id)!.output }
  })
  const decisions = await batch<Judgment>(
    'judge' + part,
    shuffle(pairs, 513),
    'Blindly compare answers A and B to each task. Use task completion, factual fidelity, constraints, expected format and the check. Penalize fabricated claims. Ignore order. No preference for length or decoration. If equally useful, tie. Return {"id":number,"winner":"A"|"B"|"tie","reason":string} per row, with a specific one-sentence English explanation.' +
      supplied,
    (j) => ['A', 'B', 'tie'].includes(j.winner) && !!j.reason
  )
  return rows.map((t, i) => {
    const { id } = t
    const { winner, reason } = decisions.get(id)!
    const arm = editedA.has(t) ? 'A' : 'B'
    const score = !edited.has(id) ? 'invalid' : winner === 'tie' ? 'tie' : winner === arm ? 'win' : 'loss'
    const inputs =
      set === 'ideas' ? { original: renderTrial(t), edited: renderTrial(t, edited.get(id)) } : undefined
    return {
      ...pairs[i],
      area: t.area,
      locked: t.request.locked,
      suggestion: candidate.get(id)!.output,
      inputs,
      arm,
      winner,
      reason,
      score,
    }
  })
}

async function main() {
  const selected = trials.filter((t) => t.set === set)
  if (selected.length !== (set === 'dev' ? 40 : 20)) throw Error('Unexpected test set size')
  const rows: Awaited<ReturnType<typeof evaluate>> = []
  for (let i = 0; i < selected.length; i += 20) rows.push(...(await evaluate(selected.slice(i, i + 20), i)))
  if (modelNames.size !== 1) throw Error('Mismatched models')
  const counts = Object.fromEntries(
    ['win', 'loss', 'tie', 'invalid'].map((key) => [key, rows.filter((r) => r.score === key).length])
  )
  const data = { set, model: [...modelNames][0], effort, rules, counts, rows }
  console.log(counts)
  writeFileSync(join(dir, set + '.json'), JSON.stringify(data, null, 2) + '\n')
}
main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
