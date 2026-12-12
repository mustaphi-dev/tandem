import { memo, createElement } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import gfm from 'remark-gfm'
const components: Components = {
  a: ({ href, children }) =>
    createElement('a', { href, target: '_blank', rel: 'noopener noreferrer' }, children),
  // Imported and generated Markdown should never issue automatic third-party requests.
  img: ({ alt }) => createElement('span', null, alt),
}
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return createElement(ReactMarkdown, { remarkPlugins: [gfm], components }, text)
})
