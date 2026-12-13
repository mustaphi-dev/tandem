import { memo, createElement } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import gfm from 'remark-gfm'
import type { Session } from '../../core/types.ts'
import { imageId, imageSource } from '../../core/images.ts'

export const Markdown = memo(function Markdown({ text, session }: { text: string; session?: Session }) {
  const components: Components = {
    a: ({ href, children }) =>
      createElement('a', { href, target: '_blank', rel: 'noopener noreferrer' }, children),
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
  return createElement(ReactMarkdown, { remarkPlugins: [gfm], components }, text)
})
