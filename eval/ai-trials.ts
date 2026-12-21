import { ideas } from './cases-ideas'
import { cases } from './cases'
import { tokens, fill } from '../src/ui/text'

const ideaTrials = ideas.map(([area, text, locked, goal, sample, check], i) => {
  const lang: 'zh' | 'en' = /[\u4e00-\u9fff]/.test(text) ? 'zh' : 'en'
  return {
    id: cases.length + i + 1,
    set: 'ideas',
    area,
    sample,
    check,
    request: { kind: 'refine' as const, lang, text, locked, goal },
  }
})

export const trials = [...cases, ...ideaTrials]
export type Trial = (typeof trials)[number]

export function usableSlots(t: Trial, candidate: string) {
  const names = tokens(candidate)
  if ('goal' in t.request) return names.length === 1 && !!names[0].trim()
  return names.every((name) => tokens(t.request.text).includes(name))
}

/** The app appends a sample if the template is empty of slots. In the
 * exploratory set the raw version also receives the user's entire goal. */
export function renderTrial(t: Trial, candidate?: string) {
  const text = candidate ?? ('goal' in t.request ? t.request.text + '\n' + t.request.goal : t.request.text)
  const names = tokens(text)
  if (!names.length) return text + '\n\n' + t.sample
  return fill(text, Object.fromEntries(names.map((name) => [name, t.sample])))
}
