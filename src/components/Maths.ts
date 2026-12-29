import { createElement as h, useEffect, useState } from 'react'

// Loaded the first time a page has an equation. Until then, or if it fails, the LaTeX shows as text.
let render: typeof import('../katex.ts').renderMaths | undefined
const load = () =>
  Promise.all([import('../katex.ts'), import('katex/dist/katex.min.css')]).then(
    ([m]) => (render = m.renderMaths),
  )

export function Maths({ tex, display }: { tex: string; display: boolean }) {
  const [, setReady] = useState(!!render)
  useEffect(() => {
    if (!render)
      load().then(
        () => setReady(true),
        () => {},
      )
  }, [])
  let html
  try {
    html = render?.(tex, display, 'htmlAndMathml')
  } catch {
    // Not LaTeX that KaTeX knows.
  }
  return html
    ? // KaTeX escapes the text it is given and adds only its own markup.
      h('span', { className: 'maths', dangerouslySetInnerHTML: { __html: html } })
    : h('code', null, tex)
}
