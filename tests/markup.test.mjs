import test from 'node:test'
import assert from 'node:assert/strict'
import { Markdown } from '../src/components/Markdown.ts'
import { createElement } from 'react'
import { mentionedModels, mentionRange } from '../src/models.ts'
import { renderToStaticMarkup } from 'react-dom/server'
const render = (text) => renderToStaticMarkup(createElement(Markdown, { text }))
test('transcript and preview use the same Markdown component for lists, links and code', () => {
  const html = render(
    '# Plan\n\n## Priorities\n\n1. **Edit**\n2. [Review](https://example.com)\n\nUse `npm test`',
  )
  for (const tag of ['h1', 'h2', 'ol', 'li', 'strong', 'code']) assert.ok(html.includes('<' + tag + '>'))
  assert.match(html, /href="https:\/\/example.com"/)
  assert.match(html, /noopener noreferrer/)
})
test('the renderer escapes HTML and blocks unsafe links and remote images', () => {
  const html = render(
    '<script>alert("test")</script>\n\n[link](javascript:alert(1)) ![watch](https://example.org/tracker)',
  )
  assert.doesNotMatch(html, /<script|<img|javascript:|tracker/)
  assert.match(html, /&lt;script&gt;/)
})
test('mentions get a chip and code, emails and fences do not', () => {
  const html = render('Ask @GPT and team@example.org.\n\n`@Claude`\n\n```\n@Mistral\n```')
  assert.equal(html.match(/class="ping"/g)?.length, 1)
  assert.match(html, /<span class="ping">@GPT<\/span>/)
  assert.match(html, /team@example.org/)
  assert.match(html, /<code>@Claude<\/code>/)
})
test('a name gets its chip after a dash or a quote, and an address or a link stays plain', () => {
  const team = [{ handle: 'Kimi', family: 'kimi', name: 'Kimi K3.1' }]
  for (const before of ['right\u2014', 'right\u2013', 'right--', '\u201c', '"', '*', '(', 'see ', '']) {
    const text = before + '@Kimi said so'
    assert.match(render(text), /<span class="ping">@Kimi<\/span>/, text)
    assert.deepEqual(mentionedModels({ team }, text), ['Kimi'], text)
    assert.equal(mentionRange(before + '@Ki', before.length + 3)?.start, before.length, text)
  }
  for (const text of ['ada@kimi.com', 'ada.@kimi', 'jos\u00e9@kimi.com', 'medium.com/@kimi', 'x.com?by=@kimi']) {
    assert.doesNotMatch(render(text), /class="ping"/, text)
    assert.deepEqual(mentionedModels({ team }, text), [], text)
    assert.equal(mentionRange(text, text.length), null, text)
  }
  // A command still needs a space or a bracket before it.
  assert.doesNotMatch(render('and/critique, or\u2014/critique'), /command-chip/)
  assert.match(render('Use /critique'), /<span class="command-chip">\/critique<\/span>/)
})
test('fenced code and GFM tables survive preview', () => {
  const html = render('```js\nconst name = "<b>"\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |')
  assert.match(html, /<table>/)
  assert.match(html, /language-js/)
  assert.match(html, /&lt;b&gt;/)
})
test('a code block names its language and has a copy button; one without a language has only the button', () => {
  const html = render('```rust\nfn main() {}\n```\n\n```\nMaximum: 6\n```')
  assert.match(html, /<span>rust<\/span>/)
  assert.equal(html.match(/aria-label="Copy code"/g)?.length, 2)
  assert.match(html, /<div class="code-block plain">/)
})
test('a complete SVG is shown as a picture, only ever in an img; anything else stays code', () => {
  const shown = (code, lang = 'svg') => render('```' + lang + '\n' + code + '\n```')
  const svg = '<svg viewBox="0 0 9 9"><title>A unicorn</title><script>alert(1)</script></svg>'
  for (const lang of ['svg', 'xml', 'html', '']) {
    const html = shown('<?xml version="1.0"?>\n<!-- drawn -->\n' + svg, lang)
    assert.match(html, /<img class="drawing" src="data:image\/svg\+xml,[^"<]+" alt="A unicorn"/)
    assert.match(html, /Show code/)
    assert.match(html, /aria-label="Copy code"/)
    assert.doesNotMatch(html, /<script|<pre/)
  }
  // The white behind a drawing has the drawing's shape. A box that makes no sense is left alone.
  assert.match(shown('<svg viewBox="0 0 200 100"></svg>'), /style="aspect-ratio:2;width:min\(100%, 840px\)"/)
  for (const box of ['0 0 0 0', '0 0 9', 'a b c d', '0 0 9 0'])
    assert.doesNotMatch(shown(`<svg viewBox="${box}"></svg>`), /style=/)
  // An image needs the namespace, and only once.
  const address = (code) => decodeURIComponent(/src="data:image\/svg\+xml,([^"]+)"/.exec(shown(code))[1])
  assert.match(address(svg), /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox/)
  assert.equal(address('<svg xmlns="http://www.w3.org/2000/svg"></svg>').match(/xmlns/g).length, 1)
  assert.match(shown('<svg>\ud83e</svg>'), /class="drawing"/)
  for (const code of [svg.slice(0, 40), '<p>Hi</p>' + svg, svg + '\nconst a = 1', '<svgx></svg>'])
    assert.doesNotMatch(shown(code), /<img/)
})
test('coloured code stays escaped', async () => {
  const { default: hljs } = await import('highlight.js/lib/common')
  for (const language of ['html', 'javascript', 'rust', 'markdown']) {
    const { value } = hljs.highlight('<img src=x onerror=alert(1)> "</span><script>"', { language })
    assert.doesNotMatch(value.replace(/<\/?span( class="[\w\s-]+")?>/g, ''), /</)
  }
})
