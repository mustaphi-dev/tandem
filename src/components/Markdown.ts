import { Children, memo, createElement, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import gfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import type { Session } from '../../core/types.ts'
import { imageId, imageSource, readLayout } from '../../core/images.ts'
import { codeMaths, mathsToCode } from '../../core/maths.ts'
import { beforeTag } from '../models.ts'
import { commandMode } from '../workspace.js'
import { Pre } from './CodeBlock.ts'
import { Maths } from './Maths.ts'

// A browser takes a <source> before the <img> beside it, and its address is not checked below.
const tagNames = [...(defaultSchema.tagNames || []), 'br'].filter((tag) => tag !== 'picture' && tag !== 'source')

// Names can hold spaces and dots, so the known ones are tried first, longest first.
const token = (known: string[] = []) =>
  new RegExp(
    '((?:' +
      beforeTag +
      ')(?=@)|(?:^|[\\s([{,;:])(?=/))((@(?:' +
      known.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '|').join('') +
      '[a-z0-9_][\\w-]*))|(\\/([a-z][\\w-]*)))(?![\\w-])',
    'giu',
  )
// In a reply, `known` holds the models in this chat. A name that is not one of them called nobody, so it stays plain.
function mark(text: string, known?: string[], person?: boolean): ReactNode {
  if (!/[@/]/.test(text)) return text
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(token(known))) {
    if (match[5] && !commandMode(match[5])) continue
    if (match[3] && known && !person && !known.includes(match[3].slice(1).toLowerCase())) continue
    const start = match.index + match[1].length
    if (start > last) parts.push(text.slice(last, start))
    parts.push(
      createElement('span', { key: start, className: match[3] ? 'ping' : 'command-chip' }, match[2]),
    )
    last = start + match[2].length
  }
  if (!parts.length) return text
  if (last < text.length) parts.push(text.slice(last))
  return parts
}
function markChildren(children: ReactNode, known?: string[], person?: boolean) {
  return Children.map(children, (child) => (typeof child === 'string' ? mark(child, known, person) : child))
}
const text = (tag: string, known?: string[], person?: boolean) =>
  function Text({ children }: { children?: ReactNode }) {
    return createElement(tag, null, markChildren(children, known, person))
  }

export const Markdown = memo(function Markdown({
  text: body,
  session,
  images,
  names,
  person,
}: {
  text: string
  session?: Session
  // On a published page: where its images are served from.
  images?: string
  // Models that can be named, one a line, so that an unchanged list does not redraw it.
  names?: string
  // Written by a person, whose @ is marked even when that model has left.
  person?: boolean
}) {
  const known = names
    ?.toLowerCase()
    .split('\n')
    .sort((a, b) => b.length - a.length)
  const components: Components = {
    p: text('p', known, person),
    li: text('li', known, person),
    blockquote: text('blockquote', known, person),
    td: text('td', known, person),
    th: text('th', known, person),
    h1: text('h1', known, person),
    h2: text('h2', known, person),
    h3: text('h3', known, person),
    h4: text('h4', known, person),
    strong: text('strong', known, person),
    em: text('em', known, person),
    pre: Pre as Components['pre'],
    code: ({ className, children }) => {
      const maths = typeof children === 'string' && codeMaths(children)
      return maths ? createElement(Maths, maths) : createElement('code', { className }, children)
    },
    a: ({ href, children }) =>
      createElement(
        'a',
        { href, target: '_blank', rel: 'noopener noreferrer' },
        markChildren(children, known, person),
      ),
    // Only render attachments belonging to the current draft. A pasted or
    // generated remote image must never trigger a third-party request.
    img: ({ src, alt }) => {
      const id = typeof src === 'string' ? imageId(src) : undefined
      const url = id && (images ? images + id : session && imageSource(session, id))
      const { name, align, width } = readLayout(alt)
      return url
        ? createElement('img', { src: url, className: 'draft-image', 'data-align': align, width, alt: name, loading: 'lazy' })
        : createElement('span', null, name)
    },
  }
  return createElement(
    ReactMarkdown,
    {
      remarkPlugins: [gfm],
      rehypePlugins: [
        [rehypeRaw, { tagfilter: true }],
        [rehypeSanitize, { ...defaultSchema, tagNames }],
      ],
      components,
    },
    mathsToCode(body),
  )
})
