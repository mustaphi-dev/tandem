import { createElement as h, useEffect, useState, type ReactElement } from 'react'
import { Check, Copy, X } from 'lucide-react'
import type { HLJSApi } from 'highlight.js'

// Loaded the first time a reply has code. Until then, or if it fails, the code shows in one colour.
let hljs: HLJSApi | undefined
const load = () => import('highlight.js/lib/common').then((m) => (hljs = m.default))

/**
 * The address of the picture, when the code is one complete SVG. It is only ever given to an <img>, where
 * browsers run no script and load no other file.
 */
export function drawing(code: string) {
  const svg = code.trim()
  const bare = svg.replace(/<!--[\s\S]*?-->/g, '').trim()
  if (!/^(<\?xml[^>]*>)?\s*(<!DOCTYPE svg[^>[]*>)?\s*<svg[\s>][\s\S]*<\/svg>$/i.test(bare)) return
  // A page draws an SVG without its namespace, but an image does not.
  const named = /<svg[^>]*\sxmlns\s*=/i.test(svg)
    ? svg
    : svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')
  // Half of a broken emoji would make encodeURIComponent throw.
  return 'data:image/svg+xml,' + encodeURIComponent(named.replace(/\p{Surrogate}/gu, ''))
}
/** The drawing's own shape, so the white behind it ends where the picture does. */
function shape(code: string) {
  const box = /<svg[^>]*\sviewBox\s*=\s*["']([^"']+)/i
    .exec(code)?.[1]
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  const ratio = box?.length === 4 ? box[2] / box[3] : 0
  return ratio > 0 && ratio < Infinity
    ? { aspectRatio: String(ratio), width: `min(100%, ${Math.round(420 * ratio)}px)` }
    : undefined
}
export function CodeBlock({ code, lang = '' }: { code: string; lang?: string }) {
  const [, setReady] = useState(!!hljs)
  const [copied, setCopied] = useState<boolean>()
  const [asCode, setAsCode] = useState(false)
  const [broken, setBroken] = useState('')
  const picture = drawing(code)
  const drawn = picture && picture !== broken ? picture : undefined
  useEffect(() => {
    if (lang && !hljs)
      load().then(
        () => setReady(true),
        () => {},
      )
  }, [lang])
  useEffect(() => {
    if (copied === undefined) return
    const timer = setTimeout(() => setCopied(undefined), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  const known = lang ? hljs?.getLanguage(lang) : undefined
  const className = lang ? 'language-' + lang : undefined
  const label =
    copied === undefined ? 'Copy code' : copied ? 'Copied' : 'Couldn’t copy. Select the code instead.'
  return h(
    'div',
    { className: 'code-block' + (lang || drawn ? '' : ' plain') },
    h(
      'div',
      { className: 'code-head' },
      (lang || drawn) && h('span', null, drawn ? 'SVG' : known?.name?.split(',')[0] || lang),
      drawn &&
        h(
          'button',
          {
            type: 'button',
            className: 'drawn',
            onClick: () => setAsCode(!asCode),
          },
          asCode ? 'Show drawing' : 'Show code',
        ),
      h(
        'button',
        {
          type: 'button',
          className: 'iconbtn muted',
          title: label,
          'aria-label': label,
          onClick: () =>
            navigator.clipboard.writeText(code).then(
              () => setCopied(true),
              () => setCopied(false),
            ),
        },
        h(copied === undefined ? Copy : copied ? Check : X),
      ),
      h('span', { className: 'sr-only', role: 'status' }, copied === undefined ? '' : label),
    ),
    drawn && !asCode
      ? h('img', {
          className: 'drawing',
          src: drawn,
          alt: /<title[^>]*>([^<]+)/i.exec(code)?.[1].trim() || 'Drawing',
          style: shape(code),
          onError: () => setBroken(drawn),
        })
      : h(
          'pre',
          // Long lines scroll sideways, so the keyboard has to be able to reach them.
          lang ? { tabIndex: 0 } : null,
          known
            ? // highlight.js escapes the code and adds only its own <span class="hljs-…">.
              h('code', {
                className,
                dangerouslySetInnerHTML: {
                  __html: hljs!.highlight(code, {
                    language: lang,
                    ignoreIllegals: true,
                  }).value,
                },
              })
            : h('code', { className }, code),
        ),
  )
}

/** The `pre` that react-markdown gives for a fenced block. */
export function Pre({ children }: { children?: unknown }) {
  const { className, children: code } =
    (children as ReactElement<{ className?: string; children?: unknown }>)?.props || {}
  return h(CodeBlock, {
    code: String(code ?? '').replace(/\n$/, ''),
    lang: /language-(\S+)/.exec(className || '')?.[1],
  })
}
