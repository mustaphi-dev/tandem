export type Hunk = { same: string[] } | { removed: string[]; added: string[] }

// Paragraphs, lists and headings are the unit of review. Fenced code stays whole.
export function blocks(text: string) {
  const result: string[] = []
  let current: string[] = [],
    fence = ''
  for (const line of text.split('\n')) {
    const marker = /^\s*(```|~~~)/.exec(line)?.[1]
    if (marker && (!fence || fence === marker)) fence = fence ? '' : marker
    if (!fence && !line.trim()) {
      if (current.length) result.push(current.join('\n'))
      current = []
    } else current.push(line)
  }
  if (current.length) result.push(current.join('\n'))
  return result
}

export function compare(before: string, after: string): Hunk[] {
  const a = blocks(before),
    b = blocks(after)
  const key = (s: string) => s.replace(/\s+/g, ' ').trim()
  // Longest common subsequence of blocks, filled from the end.
  const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i][j] =
        key(a[i]) === key(b[j]) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
  const hunks: Hunk[] = []
  const push = (kind: 'same' | 'removed' | 'added', block: string) => {
    const last = hunks.at(-1)
    if (kind === 'same') {
      if (last && 'same' in last) last.same.push(block)
      else hunks.push({ same: [block] })
      return
    }
    if (last && 'removed' in last) last[kind].push(block)
    else hunks.push({ removed: [], added: [], [kind]: [block] } as Hunk)
  }
  let i = 0,
    j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && key(a[i]) === key(b[j])) {
      push('same', b[j])
      i++
      j++
    } else if (j < b.length && (i === a.length || table[i][j + 1] >= table[i + 1][j]))
      push('added', b[j++])
    else push('removed', a[i++])
  }
  return hunks
}

export const changes = (hunks: Hunk[]) => hunks.filter((h) => 'added' in h).length

// Undecided changes count as accepted.
export function apply(hunks: Hunk[], decisions: (boolean | null)[] = []) {
  let n = -1
  return hunks
    .flatMap((h) => ('same' in h ? h.same : decisions[++n] === false ? h.removed : h.added))
    .join('\n\n')
}

export function splitDisagreements(text: string) {
  const match = /(?:^|\n)#{1,4}\s*(?:Open\s+)?Disagreements\s*:?\s*\n([\s\S]*)$/i.exec(text)
  if (!match) return { text, disagreements: [] }
  const disagreements = match[1]
    .replace(/(?:^|\n)\s*(?:---|\*\*\*|___)\s*$/g, '')
    .split(/\n(?=\s*(?:[-*+]|\d+[.)])\s)/)
    .map((item) =>
      item
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((item) => item && !/^(none|n\/a|no (open )?disagreements)\b/i.test(item))
  return { text: text.slice(0, match.index).trim(), disagreements }
}
