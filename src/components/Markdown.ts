import { Children, memo, createElement, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import gfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import type { Session } from '../../core/types.ts'
import { imageId, imageSource } from '../../core/images.ts'
import { commandMode } from '../workspace.js'

const token = /(^|[\s([{,;:])((@[A-Za-z0-9_][\w-]*)|(\/([A-Za-z][\w-]*)))(?![\w-])/g
function mark(text: string): ReactNode {
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(token)) {
    if (match[5] && !commandMode(match[5])) continue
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
function markChildren(children: ReactNode) {
  return Children.map(children, (child) => (typeof child === 'string' ? mark(child) : child))
}
const text = (tag: string) =>
  function Text({ children }: { children?: ReactNode }) {
    return createElement(tag, null, markChildren(children))
  }

export const Markdown = memo(function Markdown({ text: body, session }: { text: string; session?: Session }) {
  const components: Components = {
    p: text('p'),
    li: text('li'),
    blockquote: text('blockquote'),
    td: text('td'),
    th: text('th'),
    h1: text('h1'),
    h2: text('h2'),
    h3: text('h3'),
    h4: text('h4'),
    strong: text('strong'),
    em: text('em'),
    a: ({ href, children }) =>
      createElement(
        'a',
        { href, target: '_blank', rel: 'noopener noreferrer' },
        markChildren(children),
      ),
    // Only render attachments belonging to the current draft. A pasted or
    // generated remote image must never trigger a third-party request.
    img: ({ src, alt }) => {
      const id = typeof src === 'string' ? imageId(src) : undefined
      const url = session && id ? imageSource(session, id) : undefined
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
    body,
  )
})
