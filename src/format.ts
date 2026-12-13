import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state'
import { isolateHistory } from '@codemirror/commands'

const marks = { bold: '**', italic: '_', strike: '~~', code: '`' }
const blocks = {
  paragraph: '',
  h1: '# ',
  h2: '## ',
  h3: '### ',
  list: '- ',
  numbered: '1. ',
  quote: '> ',
}
export type Format = keyof typeof marks | keyof typeof blocks | 'link'

function replace(from: number, to: number, insert: string, start: number, end = start): TransactionSpec {
  return {
    changes: { from, to, insert },
    selection: EditorSelection.range(from + start, from + end),
    annotations: isolateHistory.of('full'),
    scrollIntoView: true,
  }
}

export function format(state: EditorState, action: Format): TransactionSpec {
  const {
    doc,
    selection: {
      main: { from, to },
    },
  } = state
  const selected = doc.sliceString(from, to)
  if (action === 'link') {
    const url = /^https?:\/\/[^\s()]+$/.test(selected) ? selected : ''
    const text = url ? 'Link' : selected || 'Link'
    const insert = '[' + text + '](' + (url || 'https://') + ')'
    return url
      ? replace(from, to, insert, 1, 1 + text.length)
      : replace(from, to, insert, text.length + 3, insert.length - 1)
  }
  if (action in marks) {
    const token = marks[action as keyof typeof marks]
    const n = token.length
    if (from >= n && doc.sliceString(from - n, from) === token && doc.sliceString(to, to + n) === token)
      return replace(from - n, to + n, selected, 0, selected.length)
    if (selected.length >= 2 * n && selected.startsWith(token) && selected.endsWith(token))
      return replace(from, to, selected.slice(n, -n), 0, selected.length - 2 * n)
    return replace(from, to, token + selected + token, n, n + selected.length)
  }
  const first = doc.lineAt(from)
  const last = doc.lineAt(to > from && doc.lineAt(to).from === to ? to - 1 : to)
  const lines = doc.sliceString(first.from, last.to).split('\n')
  const prefix = blocks[action as keyof typeof blocks]
  const strip = /^(?:#{1,6}|[-+*>]|\d+[.)])\s+/
  const remove = lines.every((line) =>
    action === 'numbered' ? /^\d+\. /.test(line) : line.startsWith(prefix),
  )
  let caret = 0
  const insert = lines
    .map((line, i) => {
      const clean = line.replace(strip, '')
      const marker = remove ? '' : action === 'numbered' ? i + 1 + '. ' : prefix
      if (i === 0) caret = marker.length + Math.max(0, from - first.from - (line.length - clean.length))
      return marker + clean
    })
    .join('\n')
  return replace(
    first.from,
    last.to,
    insert,
    from === to ? caret : 0,
    from === to ? caret : insert.length,
  )
}

export function insertImage(
  state: EditorState,
  id: string,
  fileName: string,
  at = state.selection.main.head,
) {
  const alt =
    fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[^\p{L}\p{N} ._-]+/gu, ' ')
      .trim()
      .slice(0, 80) || 'Image'
  const before = state.doc.sliceString(Math.max(0, at - 2), at)
  const padding = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const insert = padding + '![' + alt + '](images/' + id + ')\n\n'
  return replace(at, at, insert, insert.length)
}
