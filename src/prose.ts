/** Turn a model's inline • separators into real nested bullets, outside code. */
export function shapeReply(text: string) {
  return text
    .split(/(```[\s\S]*?```)/g)
    .map((part, index) => (index % 2 ? part : part.split('\n').map(loosenLine).join('\n')))
    .join('')
}

function loosenLine(line: string) {
  const plain = line.match(/^(\s*)[•·]\s+(.*)$/)
  if (plain) return plain[1] + '- ' + plain[2]
  const item = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/)
  if (!item) return line
  const bits = splitMarks(item[3])
  if (bits.length < 2) return line
  const nest = ' '.repeat(item[1].length + 3)
  return [
    item[1] + item[2] + ' ' + bits[0].trim(),
    ...bits.slice(1).map((bit) => nest + '- ' + bit.trim()),
  ].join('\n')
}

function splitMarks(body: string) {
  const parts: string[] = []
  let buf = ''
  let code = false
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '`') {
      code = !code
      buf += '`'
      continue
    }
    if (!code && (body.startsWith(' • ', i) || body.startsWith(' · ', i))) {
      parts.push(buf)
      buf = ''
      i += 2
      continue
    }
    buf += body[i]
  }
  parts.push(buf)
  return parts.map((part) => part.trim()).filter(Boolean)
}

/**
 * Completed lines can be formatted once. The unfinished line stays a growing
 * tail so the earlier reply does not reflow on every token.
 */
export function streamingParts(text: string) {
  let fence = false
  let fenceAt = 0
  for (let i = 0; i < text.length; i++) {
    if ((i === 0 || text[i - 1] === '\n') && text.startsWith('```', i)) {
      if (!fence) fenceAt = i
      fence = !fence
    }
  }
  if (fence) return { done: text.slice(0, fenceAt), tail: text.slice(fenceAt), code: true }
  const breakAt = text.endsWith('\n') ? text.length : text.lastIndexOf('\n') + 1
  return { done: text.slice(0, breakAt), tail: text.slice(breakAt), code: false }
}

export function inlineRuns(source: string) {
  let text = source
  if (text.split('`').length % 2 === 0) text += '`'
  if (text.split('**').length % 2 === 0) text += '**'
  const runs: { kind: 'text' | 'strong' | 'code'; value: string }[] = []
  let buf = ''
  let i = 0
  const flush = () => {
    if (buf) runs.push({ kind: 'text', value: buf })
    buf = ''
  }
  while (i < text.length) {
    if (text.startsWith('**', i)) {
      const end = text.indexOf('**', i + 2)
      if (end !== -1) {
        flush()
        runs.push({ kind: 'strong', value: text.slice(i + 2, end) })
        i = end + 2
        continue
      }
    }
    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1)
      if (end !== -1) {
        flush()
        runs.push({ kind: 'code', value: text.slice(i + 1, end) })
        i = end + 1
        continue
      }
    }
    buf += text[i]
    i++
  }
  flush()
  return runs
}
