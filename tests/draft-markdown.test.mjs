import assert from 'node:assert/strict'
import { test } from 'node:test'
import { displayMarkdown, markdownToHtml, storedMarkdown, tidyMarkdown } from '../src/draft-markdown.ts'

test('image ids survive a trip through the visual editor', () => {
  const urls = new Map()
  const shown = displayMarkdown(
    'Before\n\n![Lake](images/abcdef0123456789)\n\nAfter',
    (id) => 'blob:local/' + id,
    urls,
  )
  assert.equal(shown, 'Before\n\n![Lake](blob:local/abcdef0123456789)\n\nAfter')
  assert.equal(storedMarkdown(shown, urls), 'Before\n\n![Lake](images/abcdef0123456789)\n\nAfter')
})

test('markup leftovers are removed before the draft is shown', () => {
  assert.equal(tidyMarkdown('- Regional hotspot theft rates \\\n- Next\n'), '- Regional hotspot theft rates \n- Next\n')
  assert.equal(tidyMarkdown('Checklist.<br>• Real-time alerts.'), 'Checklist.\n• Real-time alerts.')
  const cell = tidyMarkdown('| For Students | For staff |\n| --- | --- |\n| • One-stop checklist. • Real-time alerts. | • Support. • Updates. |')
  assert.match(cell, /• One-stop checklist\.<br>• Real-time alerts\./)
  const table = tidyMarkdown('- Claim ratio | Mustapha | 1 week\n- Dexory | Ops | 2 weeks')
  assert.match(table, /^\| Claim ratio \| Mustapha \| 1 week \|/)
  assert.doesNotMatch(table, /<br>/)
  const broken = tidyMarkdown(
    [
      '|----------|----------|--------------------|',
      '| **University International Offices** | Content provider | Aligns with their mandate to',
      'ensure compliant student settlement. |',
      '',
      '| Stakeholder | Role in App | Reason to Participate |',
      '| --- | --- | --- |',
    ].join('\n'),
  )
  assert.match(broken, /^\| Stakeholder \| Role in App \| Reason to Participate \|/)
  assert.match(broken, /mandate to ensure compliant student settlement/)
  assert.doesNotMatch(broken, /\|----------\|/)
})

test('a picture keeps its place and size in the saved text (#311)', async () => {
  const { placeImages, readLayout, withLayout, withoutLayout } = await import('../core/images.ts')
  for (const layout of [{ align: 'center' }, { align: 'right', width: 320 }, { align: 'left', width: 90 }, { align: 'left' }])
    assert.deepEqual(readLayout(withLayout('A {big} dog', layout)), { name: 'A {big} dog', ...layout })
  assert.equal(withLayout('Dog', { align: 'left' }), 'Dog')
  assert.deepEqual(readLayout(withLayout('', { align: 'center' })), { name: '', align: 'center' })

  const line = '![Dog {right 320}](images/abcdef0123456789)'
  assert.equal(storedMarkdown(line.replace('{', '\\{').replace('}', '\\}'), new Map()), line)
  assert.equal(withoutLayout('Hi {left}\n\n' + line), 'Hi {left}\n\n![Dog](images/abcdef0123456789)')
  // A model that writes the text again can't move it.
  assert.equal(placeImages('New\n\n![A dog](images/abcdef0123456789)', [], 'Old\n\n' + line), 'New\n\n' + line)
})

test('the editor gets no picture from outside, in Markdown or HTML', () => {
  const own = '/api/images/s1/0123456789abcdef'
  const html = (text) => markdownToHtml(text, (src) => src === own)
  const outside = 'https://example.org/track?words=secret'
  for (const text of [
    `![Lake](${outside})`,
    `![Lake][1]\n\n[1]: ${outside}`,
    `| a |\n| --- |\n| ![Lake](${outside}) |`,
    `[![Lake](${outside})](https://example.org)`,
    `<img src="${outside}">`,
    `Text <img\nsrc="${outside}"\nonerror="alert(1)">`,
    `<video\nsrc="${outside}"></video>`,
    `<picture\n><source\nsrcset="${outside}"></picture>`,
    `<div\nstyle="background:url(${outside})">x</div>`,
    '![Lake](//example.org/a.png)',
    '![Lake](data:image/svg+xml,<svg/>)',
  ])
    assert.doesNotMatch(html(text), /<(?!\/?(p|a|blockquote|table|thead|tbody|tr|th|td)\b)/, text)
  assert.match(html(`![Lake](${outside})`), /<a href="https:\/\/example.org[^"]*">Lake<\/a>/, 'it is a link instead')
  assert.match(html(`![Lake](${own})`), /<img src="\/api\/images\/s1\/0123456789abcdef" alt="Lake">/)
  assert.match(html('![Lake](images/0123456789abcdef)'), /<img src="images\/0123456789abcdef"/, 'not loaded yet')
  assert.match(html('| a | b | c |\n| --- | --- | --- |\n| • x<br>• y | 1 | 2 |'), /• x<br>• y/)
})
