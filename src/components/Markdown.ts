import { Children, memo, createElement, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import gfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import type { Session } from '../../core/types.ts'
import { imageId, imageSource } from '../../core/images.ts'
import { codeMaths, mathsToCode } from '../../core/maths.ts'
import { commandMode } from '../workspace.js'
import { Pre } from './CodeBlock.ts'
import { Maths } from './Maths.ts'

const token = /(^|[\s([{,;:])((@[A-Za-z0-9_][\w-]*)|(\/([A-Za-z][\w-]*)))(?![\w-])/g
// In a reply, `known` holds the models in this chat. A name that is not one of them called nobody, so it stays plain.
function mark(text: string, known?: string[]): ReactNode {
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(token)) {
    if (match[5] && !commandMode(match[5])) continue
    if (match[3] && known && !known.includes(match[3].slice(1).toLowerCase())) continue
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
function markChildren(children: ReactNode, known?: string[]) {
  return Children.map(children, (child) => (typeof child === 'string' ? mark(child, known) : child))
}
const text = (tag: string, known?: string[]) =>
  function Text({ children }: { children?: ReactNode }) {
    return createElement(tag, null, markChildren(children, known))
  }

export const Markdown = memo(function Markdown({
  text: body,
  session,
  images,
  names,
}: {
  text: string
  session?: Session
  // On a published page: where its images are served from.
  images?: string
  // Models a reply can name, joined with spaces so that an unchanged list does not redraw it.
  names?: string
}) {
  const known = names?.toLowerCase().split(' ')
  const components: Components = {
    p: text('p', known),
    li: text('li', known),
    blockquote: text('blockquote', known),
    td: text('td', known),
    th: text('th', known),
    h1: text('h1', known),
    h2: text('h2', known),
    h3: text('h3', known),
    h4: text('h4', known),
    strong: text('strong', known),
    em: text('em', known),
    pre: Pre as Components['pre'],
    code: ({ className, children }) => {
      const maths = typeof children === 'string' && codeMaths(children)
      return maths ? createElement(Maths, maths) : createElement('code', { className }, children)
    },
    a: ({ href, children }) =>
      createElement(
        'a',
        { href, target: '_blank', rel: 'noopener noreferrer' },
        markChildren(children, known),
      ),
    // Only render attachments belonging to the current draft. A pasted or
    // generated remote image must never trigger a third-party request.
    img: ({ src, alt }) => {
      const id = typeof src === 'string' ? imageId(src) : undefined
      const url = id && (images ? images + id : session && imageSource(session, id))
      return url
        ? createElement('img', { src: url, className: 'draft-image', alt, loading: 'lazy' })
        : createElement('span', null, alt)
    },
  }
  return createElement(
    ReactMarkdown,
    {
      remarkPlugins: [gfm],
      rehypePlugins: [
        [rehypeRaw, { tagfilter: true }],
        [rehypeSanitize, { ...defaultSchema, tagNames: [...(defaultSchema.tagNames || []), 'br'] }],
      ],
      components,
    },
    mathsToCode(body),
  )
})
