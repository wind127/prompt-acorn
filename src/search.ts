export function compact(value: string) {
  return value.replace(/\s+/gu, ' ').trim()
}

export function folded(value: string) {
  return compact(value).toLowerCase()
}

// The index stores lowercase, single-spaced text. Return positions in the
// original string so snippets and highlighting never modify the user's text.
export function* occurrences(text: string, needle: string) {
  if (!needle) return
  const line = text.replace(/\s+/gu, ' ')
  const lower = line.toLowerCase()
  let offset = lower.indexOf(needle)
  if (offset < 0) return

  // Most strings can use the offsets directly. Only walk the source when a
  // whitespace run shrank or a case mapping expanded (e.g. İ to i + dot).
  const direct = text.length === line.length && line.length === lower.length
  const units = direct ? null : text.matchAll(/\s+|\S/gu)
  let start = 0,
    end = 0,
    foldedEnd = 0
  function seek(position: number) {
    while (foldedEnd <= position) {
      const unit = units!.next().value![0]
      start = end
      end += unit.length
      foldedEnd += /\s/u.test(unit) ? 1 : unit.toLowerCase().length
    }
  }
  while (offset >= 0) {
    const limit = offset + needle.length
    if (direct) yield { start: offset, end: limit }
    else {
      seek(offset)
      const left = start
      seek(limit - 1)
      yield { start: left, end }
    }
    offset = lower.indexOf(needle, limit)
  }
}
