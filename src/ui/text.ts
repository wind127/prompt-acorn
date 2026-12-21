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
  if (!query.trim()) return [text]
  return text.split(new RegExp('(' + query.trim().replace(/[.*+?^$()|[\]\\]/g, '\\$&') + ')', 'ig'))
}
