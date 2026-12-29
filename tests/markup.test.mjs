import test from 'node:test'
import assert from 'node:assert/strict'
import { Markdown } from '../src/components/Markdown.ts'
import { createElement } from 'react'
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
test('coloured code stays escaped', async () => {
  const { default: hljs } = await import('highlight.js/lib/common')
  for (const language of ['html', 'javascript', 'rust', 'markdown']) {
    const { value } = hljs.highlight('<img src=x onerror=alert(1)> "</span><script>"', { language })
    assert.doesNotMatch(value.replace(/<\/?span( class="[\w\s-]+")?>/g, ''), /</)
  }
})
