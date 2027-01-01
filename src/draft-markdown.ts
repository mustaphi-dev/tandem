import { Marked } from 'marked'
import { imageId } from '../core/images.ts'
import { replaceMaths } from '../core/maths.ts'

// The editor shows images, while the saved draft keeps the short images/<id> form.
export function displayMarkdown(
  markdown: string,
  resolve: (id: string) => string | undefined,
  urls: Map<string, string>,
) {
  return markdown.replace(/!\[([^\]]*)\]\(images\/([a-f0-9]{16})\)/g, (full, alt, id) => {
    const src = resolve(id)
    if (!src) return full
    urls.set(src, id)
    return `![${alt}](${src})`
  })
}

export function storedMarkdown(markdown: string, urls: Map<string, string>) {
  // The editor shows an equation as code holding its LaTeX. See markdownToHtml.
  let out = markdown.replace(/`(\$\$?)([^`\n]+)\1`/g, '$1$2$1')
  for (const [src, id] of [...urls.entries()].sort((a, b) => b[0].length - a[0].length))
    out = out.split(src).join('images/' + id)
  return tidyMarkdown(out)
}

type Row = { cells: string[]; sep: boolean }

function isSepCell(cell: string) {
  return /^:?-{3,}:?$/.test(cell)
}

// A row needs at least three cells, so ordinary "a | b" prose is left alone.
function rowFrom(line: string): Row | undefined {
  const trimmed = line.trim().replace(/^\s*[-*]\s+/, '')
  if (!trimmed.includes('|') || trimmed.startsWith('```')) return
  if (!trimmed.startsWith('|') && (trimmed.match(/\|/g) || []).length < 2) return
  const body = trimmed.replace(/^\|/, '').replace(/\|$/, '')
  const cells = body.split('|').map((cell) => cell.trim())
  if (cells.length < 3) return
  return { cells, sep: cells.every(isSepCell) }
}

function breakBulletLines(cell: string) {
  const normalized = cell.replace(/&lt;\s*br\s*\/?\s*&gt;/gi, '<br>').replace(/<br\s*\/?>/gi, '<br>')
  const parts = normalized
    .split(/\s*<br>\s*•\s*|\s+•\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.length < 2 || !normalized.includes('•')) return normalized.replace(/<br>/g, ' ')
  return parts.map((part) => (part.startsWith('•') ? part : '• ' + part)).join('<br>')
}

function tableText(rows: Row[]) {
  const data = rows.filter((row) => !row.sep)
  if (!data.length) return ''
  const width = Math.max(...data.map((row) => row.cells.length))
  const line = (cells: string[]) =>
    '| ' +
    Array.from({ length: width }, (_, index) => breakBulletLines(cells[index] || '')).join(' | ') +
    ' |'
  return [line(data[0].cells), '| ' + Array(width).fill('---').join(' | ') + ' |', ...data.slice(1).map((row) => line(row.cells))].join(
    '\n',
  )
}

function sameWidth(a: Row[], b: Row[]) {
  const width = (rows: Row[]) => Math.max(0, ...rows.filter((row) => !row.sep).map((row) => row.cells.length))
  return width(a) > 0 && width(a) === width(b)
}

// A separator that landed above its rows, and a header that landed below them, become one table.
function repairTables(markdown: string) {
  const lines = markdown.split('\n')
  const pieces: ({ kind: 'text'; text: string } | { kind: 'table'; rows: Row[] })[] = []
  let rows: Row[] | undefined
  const close = () => {
    if (!rows?.some((row) => !row.sep)) {
      rows = undefined
      return
    }
    pieces.push({ kind: 'table', rows })
    rows = undefined
  }
  for (const line of lines) {
    const row = rowFrom(line)
    if (row) {
      rows ??= []
      if (!row.sep || !rows.some((item) => item.sep)) rows.push(row)
      continue
    }
    if (rows && line.trim() && !/^\s*#{1,6}\s/.test(line)) {
      const last = [...rows].reverse().find((item) => !item.sep)
      if (last) {
        last.cells[last.cells.length - 1] += ' ' + line.trim().replace(/\|$/, '').trim()
        continue
      }
    }
    close()
    pieces.push({ kind: 'text', text: line })
  }
  close()
  for (let index = 0; index < pieces.length; index++) {
    const current = pieces[index]
    if (current.kind !== 'table' || !current.rows[0]?.sep) continue
    let next = index + 1
    while (true) {
      const gap = pieces[next]
      if (gap?.kind !== 'text' || gap.text.trim()) break
      next++
    }
    const header = pieces[next]
    if (header?.kind !== 'table' || !sameWidth(current.rows, header.rows)) continue
    const titles = header.rows.filter((row) => !row.sep)
    if (titles.length !== 1) continue
    current.rows = [titles[0], ...current.rows.filter((row) => !row.sep)]
    pieces.splice(index + 1, next - index)
  }
  return pieces
    .map((piece) => (piece.kind === 'text' ? piece.text : tableText(piece.rows)))
    .filter((piece, index, all) => piece !== '' || all[index - 1] !== '')
    .join('\n')
}

export function tidyMarkdown(markdown: string) {
  // The cleaning below removes backslashes and splits on |, which would break an equation.
  const maths: string[] = []
  const held = replaceMaths(markdown, (tex, display) => {
    const sign = display ? '$$' : '$'
    return '\uE002' + (maths.push(sign + tex + sign) - 1) + '\uE003'
  })
  const plain = held
    .replace(/&lt;\s*br\s*\/?\s*&gt;/gi, '<br>')
    .replace(/<br\s*\/?>/gi, '<br>')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<(?!br>)[^>\n]+>/gi, '')
    .replace(/\\(?=[ \t]*$)/gm, '')
    .replace(/\\([\\`*_{}[\]()#+.!\-|~])/g, '$1')
  return softenTableBullets(breakLoose(repairTables(plain))).replace(
    /\uE002(\d+)\uE003/g,
    (_, index) => maths[index],
  )
}

function softenTableBullets(markdown: string) {
  return markdown
    .split('\n')
    .map((line) => {
      if (!/^\s*\|/.test(line)) return line
      const body = line.trim().replace(/^\|/, '').replace(/\|$/, '')
      const cells = body.split('|').map((cell) => cell.trim())
      if (cells.length < 2 || cells.every(isSepCell)) return line
      return '| ' + cells.map(breakBulletLines).join(' | ') + ' |'
    })
    .join('\n')
}

function breakLoose(markdown: string) {
  return markdown
    .split('\n')
    .map((line) =>
      /^\s*\|/.test(line) ? line : line.replace(/&lt;\s*br\s*\/?\s*&gt;/gi, '\n').replace(/<br\s*\/?>/gi, '\n'),
    )
    .join('\n')
}

const escaped = (text: string) =>
  text.replace(/[&<>"]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]!)

/**
 * For the editor, which loads every address it gets. `own` says whether an address is one of the draft's own
 * pictures. Any other picture becomes a link, and HTML is shown as text (ADR-0010).
 */
export function markdownToHtml(markdown: string, own = (_src: string) => false) {
  const text = replaceMaths(tidyMarkdown(markdown), (tex, display) => {
    const sign = display ? '$$' : '$'
    return '`' + sign + tex + sign + '`'
  })
  const marked = new Marked({
    gfm: true,
    renderer: {
      html: ({ text }) => escaped(text).replace(/&lt;br&gt;/g, '<br>'),
      image({ href, text }) {
        // false: as usual. An images/<id> address is one that is not known yet.
        if (own(href) || imageId(href)) return false
        return /^https?:/i.test(href) ? `<a href="${escaped(href)}">${escaped(text || href)}</a>` : escaped(text)
      },
    },
  })
  return marked.parse(text) as string
}
