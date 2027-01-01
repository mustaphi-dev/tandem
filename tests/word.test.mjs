import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wordText } from '../src/documents.ts'
import { zipTexts } from '../src/imports/sources.js'
import { wordFile } from '../src/word.ts'

const part = async (text, options, name) =>
  (await zipTexts(await wordFile(text, { title: 'Trip', ...options }), name))[0]
const body = (text, options = {}) => part(text, options, /^word\/document\.xml$/)
const png = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
)

test('a synthesis keeps its structure as a Word document', async () => {
  const xml = await body(
    `# Plan\n\nGo in **May** & *not* June, see [the map](https://example.org/map).\n\n## Steps\n\n1. Book\n   - Train\n2. Pack\n\n> Bring cash\n\n| Day | Place |\n|---|---|\n| 1 | Porto |\n| 2 | Braga |\n\n- [x] Passport\n\n\`\`\`\na < b\nc\n\`\`\``,
  )
  const text = wordText(xml)
  for (const part of [
    'Go in May & not June, see the map.',
    'Book',
    'Train',
    'Bring cash',
    'Braga',
    '☑ Passport',
    'a < b',
  ])
    assert.ok(text.includes(part), part)
  assert.match(xml, /Heading1/)
  assert.match(xml, /Heading2/)
  assert.match(xml, /<w:tbl>/)
  assert.match(xml, /<w:hyperlink /)
  assert.match(xml, /<w:b\/>[\s\S]{0,80}May/)
  // Its own heading is the title, so the session's name is not added.
  assert.doesNotMatch(text, /Trip/)
})
test('without a heading the session name is the title, and each numbered list starts again', async () => {
  const xml = await body('1. One\n2. Two\n\nThen\n\n5. Five')
  assert.match(wordText(xml), /^\s*Trip/)
  const ids = new Set(Array.from(xml.matchAll(/<w:numId w:val="(\d+)"/g), (m) => m[1]))
  assert.equal(ids.size, 2)
  const numbering = await part('1. One\n\nThen\n\n5. Five', {}, /^word\/numbering\.xml$/)
  assert.match(numbering, /<w:start w:val="5"/)
})
test('unsafe links become text, a missing picture its description, and a saved one is included', async () => {
  const id = 'images/' + 'a'.repeat(16)
  const text = `[bad](javascript:alert(1)) ![Map](${id})`
  const without = await body(text)
  assert.doesNotMatch(without, /javascript|<w:hyperlink/)
  assert.match(wordText(without), /bad Map/)
  const pictures = new Map([[id, { data: png, width: 1200, height: 600 }]])
  const xml = await body(text, { pictures })
  // 600 pixels wide at most, with its shape kept.
  assert.match(xml, /<wp:extent cx="5715000" cy="2857500"/)
  // Where it was put in the editor, and as wide as it was made there.
  const placed = await body(`![Map {center 300}](${id})`, { pictures })
  assert.match(placed, /<w:jc w:val="center"\/>/)
  assert.match(placed, /<wp:extent cx="2857500" cy="1428750"/)
  assert.doesNotMatch(placed, /\{center/)
})
test('a document with AI text says so in its details', async () => {
  const name = /^docProps\/core\.xml$/
  assert.match(await part('Hi', { ai: true }, name), /Includes content made with AI/)
  assert.doesNotMatch(await part('Hi', {}, name), /AI/)
})

test('an equation becomes one that Word can edit', async () => {
  const xml = await body(
    'So $$x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$$ and $$\\sum_{i=1}^n a_i < 3$$.\n\n$$\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}$$ and $\\nope_1$',
  )
  for (const tag of ['oMath', 'f', 'rad', 'sSup', 'sSub', 'limUpp', 'limLow'])
    assert.ok(xml.includes('<m:' + tag + '>'), tag)
  assert.match(xml, /&lt;/)
  assert.doesNotMatch(xml, /frac|[\uE000-\uE003]/)
  assert.match(xml.replace(/<[^>]+>/g, ''), /\[1, 2; 3, 4\]/)
  // LaTeX that nothing understands stays readable.
  assert.match(xml, /\\nope_1/)
})
