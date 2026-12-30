import {
  Math as WordMath,
  MathFraction,
  MathLimitLower,
  MathLimitUpper,
  MathRadical,
  MathRun,
  MathSubScript,
  MathSubSuperScript,
  MathSuperScript,
  TextRun,
  type MathComponent,
} from 'docx'
import { renderMaths } from './katex.ts'

type Node = { tag: string; text: string; children: Node[] }
const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'" }

// KaTeX writes well-formed MathML with no comments, so this small reader is enough.
function read(xml: string) {
  const root: Node = { tag: '', text: '', children: [] }
  const open = [root]
  for (const [, close, tag, empty, text] of xml.matchAll(/<(\/?)([\w-]+)[^>]*?(\/?)>|([^<]+)/g)) {
    if (close) open.pop()
    else if (tag) {
      const node: Node = { tag, text: '', children: [] }
      open.at(-1)!.children.push(node)
      if (!empty) open.push(node)
    } else open.at(-1)!.text += text.replace(/&(\w+|#x27);/g, (all, name) => entities[name] ?? all)
  }
  return root
}

function convert(node: Node): MathComponent[] {
  const { tag, text, children } = node
  const all = () => children.flatMap(convert)
  const part = (index: number) => (children[index] ? convert(children[index]) : [])
  if (tag === 'annotation') return []
  if (tag === 'mspace') return [new MathRun(' ')]
  if (tag === 'mfrac') return [new MathFraction({ numerator: part(0), denominator: part(1) })]
  if (tag === 'msqrt') return [new MathRadical({ children: all() })]
  if (tag === 'mroot') return [new MathRadical({ children: part(0), degree: part(1) })]
  if (tag === 'msub') return [new MathSubScript({ children: part(0), subScript: part(1) })]
  if (tag === 'msup') return [new MathSuperScript({ children: part(0), superScript: part(1) })]
  if (tag === 'msubsup')
    return [new MathSubSuperScript({ children: part(0), subScript: part(1), superScript: part(2) })]
  if (tag === 'munder') return [new MathLimitLower({ children: part(0), limit: part(1) })]
  if (tag === 'mover') return [new MathLimitUpper({ children: part(0), limit: part(1) })]
  if (tag === 'munderover')
    return [
      new MathLimitUpper({
        children: [new MathLimitLower({ children: part(0), limit: part(1) })],
        limit: part(2),
      }),
    ]
  // ponytail: the docx package has no matrices, so rows are written on one line: a, b; c, d.
  if (tag === 'mtable')
    return children.flatMap((row, r) => [
      ...(r ? [new MathRun('; ')] : []),
      ...row.children
        .map(convert)
        .filter((cell) => cell.length)
        .flatMap((cell, c) => [...(c ? [new MathRun(', ')] : []), ...cell]),
    ])
  // The invisible signs KaTeX adds, such as "apply function", show as boxes in some fonts.
  const own = text.replace(/[\u2061-\u2064\u200B]/g, '')
  return children.length ? all() : own ? [new MathRun(own)] : []
}

/** An equation Word can edit. LaTeX that KaTeX does not know stays as text. */
export function wordMaths(tex: string, display: boolean) {
  try {
    return new WordMath({ children: convert(read(renderMaths(tex, display, 'mathml'))) })
  } catch {
    return new TextRun({ font: 'Courier New', text: tex })
  }
}
