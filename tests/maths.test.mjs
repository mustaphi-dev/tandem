import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { instruction } from '../core/prompt.ts'
import { mathsToCode, notionMaths, replaceMaths } from '../core/maths.ts'
import { markdownToHtml, storedMarkdown, tidyMarkdown } from '../src/draft-markdown.ts'
import { renderMaths } from '../src/katex.ts'

const found = (text) => {
  const all = []
  replaceMaths(text, (tex, display) => (all.push([tex, display]), ''))
  return all
}

test('finds every way models write equations', () => {
  assert.deepEqual(found('So \\(x^2\\) and $y_1$.'), [
    ['x^2', false],
    ['y_1', false],
  ])
  assert.deepEqual(found('$$\nx = \\frac{-b}{2a}\n$$'), [['x = \\frac{-b}{2a}', true]])
  assert.deepEqual(found('1. Then\n   \\[\n   a = b\n   \\]'), [['a = b', true]])
  assert.deepEqual(found('> $$\n> a > b\n> $$'), [['a > b', true]])
  assert.deepEqual(found('\\begin{align}a &= b \\\\ c &= d\\end{align}').length, 1)
  assert.deepEqual(found('is $ \\cos x = 1 $'), [['\\cos x = 1', false]])
  assert.deepEqual(found('the variable $n$, then \\(k\\)').length, 2)
})

test('leaves prices, code and plain brackets alone', () => {
  for (const text of [
    'It costs $5 and $10.',
    'From $5-$10, or US$20 to A$30.',
    'Pay $ now or $ later',
    'Save $5M today or pay B$ later',
    'Run `echo $HOME/$USER$` now',
    '```sh\nA=$x_1$\n```',
    '```\nunfinished $a_b$',
    'See \\[1\\] and \\(optional\\).',
    'Escaped \\$x_1\\$',
    '$$\nstill arriving',
    '$$ one\n\ntwo $$',
  ])
    assert.equal(mathsToCode(text), text)
})

test('an equation survives cleaning, tables and the editor', () => {
  const text =
    'Take \\(\\left\\{|x|\\right\\}_1\\) here.\n\n| a | b | c |\n| --- | --- | --- |\n| $|x|$ | 2 | $5 |'
  const tidy = tidyMarkdown(text)
  assert.ok(tidy.startsWith('Take $\\left\\{\\vert x\\vert \\right\\}_1$ here.'), tidy)
  assert.ok(tidy.includes('| $\\vert x\\vert$ | 2 | $5 |'), tidy)
  assert.match(markdownToHtml(text), /<td><code>\$\\vert x\\vert\$<\/code><\/td>/)
  assert.equal(tidyMarkdown(tidy), tidy)
  assert.match(markdownToHtml('$$a \\\\ b_1$$'), /<code>\$\$a \\\\ b_1\$\$<\/code>/)
  assert.equal(storedMarkdown('`$$a \\\\ b_1$$` and `$x_1$`', new Map()), '$$a \\\\ b_1$$ and $x_1$')
})

test('shows the LaTeX until the renderer loads, and cannot add links or scripts', async () => {
  const { Markdown } = await import('../src/components/Markdown.ts')
  const html = renderToStaticMarkup(createElement(Markdown, { text: '| a |\n| --- |\n| $|x|_1$ |' }))
  assert.match(html, /<td><code>\\vert x\\vert _1<\/code><\/td>/)
  for (const tex of [
    '\\href{javascript:alert(1)}{x}',
    '\\text{<img src=x onerror=alert(1)>}',
    '\\htmlStyle{position:fixed}{x}',
  ]) {
    const out = renderMaths(tex, false, 'htmlAndMathml')
    assert.doesNotMatch(out, /<img|<a |position:fixed"|href=/)
  }
})

test('Notion gets each equation block on its own lines', () => {
  assert.equal(notionMaths('Area: $$a^2$$ and \\(b_1\\), $5'), 'Area: \n$$\na^2\n$$\n and $b_1$, $5')
})

test('models are told to write maths as LaTeX, in replies and in the synthesis', () => {
  for (const text of Object.values(instruction))
    assert.match(text, /Write every mathematical expression in LaTeX/)
})
