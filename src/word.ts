import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type IRunOptions,
  type ParagraphChild,
} from 'docx'
import { lexer, type Token, type Tokens } from 'marked'
import { readLayout } from '../core/images.ts'
import { codeMaths, mathsToCode } from '../core/maths.ts'
import { tidyMarkdown } from './draft-markdown.ts'
import { wordMaths } from './word-maths.ts'

// Word can't show WebP, so pictures arrive here as PNG. Sizes are in pixels.
export type Picture = { data: Uint8Array; width: number; height: number }
type Style = Pick<IRunOptions, 'bold' | 'italics' | 'strike' | 'font' | 'style'>
type Options = { title: string; cover?: Picture; pictures?: Map<string, Picture>; ai?: boolean }

const pageWidth = 600
const sides = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT }
const headings = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
]
const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }
const plain = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name) => entities[name])
const safe = (href: string) => /^(https?:|mailto:)/i.test(href)

function image({ data, width, height }: Picture, alt = '', wanted = width) {
  const scale = Math.min(wanted, pageWidth) / width
  return new ImageRun({
    type: 'png',
    data,
    transformation: { width: Math.round(width * scale), height: Math.round(height * scale) },
    altText: { name: alt || 'Image', title: alt, description: alt },
  })
}

/** A saved synthesis as a Word document. Also opens in Google Docs and Pages. */
export function wordDocument(markdown: string, { title, cover, pictures, ai }: Options) {
  // Each numbered list gets its own numbering, so a second list starts again at its own number.
  const lists: { reference: string; levels: object[] }[] = []

  function inline(tokens: Token[] = [], style: Style = {}): ParagraphChild[] {
    return tokens.flatMap((token): ParagraphChild[] => {
      const t = token as Tokens.Generic
      if (t.type === 'strong') return inline(t.tokens, { ...style, bold: true })
      if (t.type === 'em') return inline(t.tokens, { ...style, italics: true })
      if (t.type === 'del') return inline(t.tokens, { ...style, strike: true })
      if (t.type === 'br') return [new TextRun({ break: 1 })]
      if (t.type === 'html') return /^<br/i.test(t.raw) ? [new TextRun({ break: 1 })] : []
      const maths = t.type === 'codespan' && codeMaths(plain(t.text))
      if (maths) return [wordMaths(maths.tex, maths.display)]
      if (t.type === 'codespan')
        return [new TextRun({ ...style, font: 'Courier New', text: plain(t.text) })]
      if (t.type === 'link')
        return safe(t.href)
          ? [
              new ExternalHyperlink({
                link: t.href,
                children: inline(t.tokens, { ...style, style: 'Hyperlink' }),
              }),
            ]
          : inline(t.tokens, style)
      if (t.type === 'image') {
        const picture = pictures?.get(t.href)
        const { name, width } = readLayout(t.text)
        return picture
          ? [image(picture, name, width)]
          : name
            ? [new TextRun({ ...style, text: name })]
            : []
      }
      if (t.tokens) return inline(t.tokens, style)
      return [new TextRun({ ...style, text: plain(t.text ?? t.raw).replace(/\n/g, ' ') })]
    })
  }

  function list(t: Tokens.List, level: number): (Paragraph | Table)[] {
    const reference = 'list-' + lists.length
    if (t.ordered)
      lists.push({
        reference,
        levels: Array.from({ length: 6 }, (_, n) => ({
          level: n,
          format: LevelFormat.DECIMAL,
          text: '%' + (n + 1) + '.',
          start: n === level ? Number(t.start) || 1 : 1,
          alignment: AlignmentType.START,
          style: { paragraph: { indent: { left: 720 * (n + 1), hanging: 360 } } },
        })),
      })
    const mark = t.ordered ? { numbering: { reference, level } } : { bullet: { level } }
    return t.items.flatMap((item) => {
      const [first, ...rest] = item.tokens.filter((x) => x.type !== 'space' && x.type !== 'checkbox')
      const box = item.task ? [new TextRun(item.checked ? '☑ ' : '☐ ')] : []
      const leads = first?.type === 'text' || first?.type === 'paragraph'
      const own = leads ? inline((first as Tokens.Text).tokens ?? [first]) : []
      return [
        new Paragraph({ ...mark, children: [...box, ...own] }),
        ...blocks(leads || !first ? rest : [first, ...rest], Math.min(level + 1, 5), 720 * (level + 1)),
      ]
    })
  }

  function table(t: Tokens.Table) {
    const row = (cells: Tokens.TableCell[], head = false) =>
      new TableRow({
        tableHeader: head,
        children: cells.map(
          (cell, i) =>
            new TableCell({
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              children: [
                new Paragraph({
                  alignment: t.align[i] ? sides[t.align[i]] : undefined,
                  children: inline(cell.tokens, head ? { bold: true } : {}),
                }),
              ],
            }),
        ),
      })
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [row(t.header, true), ...t.rows.map((cells) => row(cells))],
    })
  }

  function blocks(tokens: Token[], level = 0, left = 0): (Paragraph | Table)[] {
    const indent = left ? { left } : undefined
    return tokens.flatMap((token): (Paragraph | Table)[] => {
      const t = token as Tokens.Generic
      if (t.type === 'space' || t.type === 'def') return []
      if (t.type === 'heading')
        return [new Paragraph({ heading: headings[t.depth - 1], indent, children: inline(t.tokens) })]
      if (t.type === 'list') return list(t as Tokens.List, level)
      if (t.type === 'table') return [table(t as Tokens.Table), new Paragraph('')]
      if (t.type === 'hr')
        return [
          new Paragraph({
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'BBBBBB', space: 1 } },
          }),
        ]
      if (t.type === 'code')
        return [
          new Paragraph({
            indent,
            shading: { fill: 'F4F4F6' },
            children: String(t.text)
              .split('\n')
              .map((text, i) => new TextRun({ text, font: 'Courier New', size: 20, break: i ? 1 : 0 })),
          }),
        ]
      if (t.type === 'blockquote')
        return (t.tokens as Token[]).flatMap((part) =>
          part.type === 'paragraph'
            ? [
                new Paragraph({
                  indent: { left: left + 360 },
                  border: { left: { style: BorderStyle.SINGLE, size: 12, color: 'BBBBBB', space: 12 } },
                  children: inline((part as Tokens.Paragraph).tokens),
                }),
              ]
            : blocks([part], level, left + 360),
        )
      const children = t.tokens ? inline(t.tokens) : t.type === 'html' ? [] : inline([t])
      // A picture on its own line stands where it was put in the editor.
      const alone = t.tokens?.length === 1 && t.tokens[0].type === 'image' ? readLayout(t.tokens[0].text).align : 'left'
      return children.length ? [new Paragraph({ indent, alignment: sides[alone], children })] : []
    })
  }

  const text = tidyMarkdown(markdown)
  const body = blocks(lexer(mathsToCode(text)))
  return new Document({
    title,
    creator: 'Tandem',
    ...(ai ? { description: 'Includes content made with AI.' } : {}),
    numbering: { config: lists as never },
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 22 },
          paragraph: { spacing: { after: 140, line: 276 } },
        },
        heading1: { run: { size: 36, bold: true }, paragraph: { spacing: { before: 280, after: 120 } } },
        heading2: { run: { size: 28, bold: true }, paragraph: { spacing: { before: 240, after: 100 } } },
        heading3: { run: { size: 24, bold: true }, paragraph: { spacing: { before: 200, after: 80 } } },
      },
    },
    sections: [
      {
        children: [
          ...(cover ? [new Paragraph({ children: [image(cover, 'Cover')] })] : []),
          ...(/^\s*# /.test(text)
            ? []
            : [new Paragraph({ heading: HeadingLevel.HEADING_1, text: title })]),
          ...body,
        ],
      },
    ],
  })
}

export const wordFile = (markdown: string, options: Options) =>
  Packer.toBlob(wordDocument(markdown, options))
