import { folded, occurrences } from '../search'

export const tokens = (text: string) =>
  Array.from(new Set(Array.from(text.matchAll(/{{([^{}\r\n]+)}}/g), (m) => m[1])))
export function fill(text: string, fields: Record<string, string>) {
  return text.replace(/{{([^{}\r\n]+)}}/g, (all, k) =>
    Object.hasOwn(fields, k) && fields[k].trim() ? fields[k] : all
  )
}
export const splitTags = (text: string) =>
  Array.from(
    new Set(
      text
        .split(/[,，]/)
        .map((x) => x.trim())
        .filter(Boolean)
    )
  )
export function pieces(text: string, query: string) {
  const parts: string[] = []
  let cursor = 0
  for (const { start, end } of occurrences(text, folded(query))) {
    parts.push(text.slice(cursor, start), text.slice(start, end))
    cursor = end
  }
  parts.push(text.slice(cursor))
  return parts
}
