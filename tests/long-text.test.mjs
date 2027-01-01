import assert from 'node:assert/strict'
import test from 'node:test'
import { withoutCopies } from '../core/files.ts'
import { notionMaths } from '../core/maths.ts'
import { safeSources } from '../core/search.ts'
import { publicPage } from '../server/public.ts'

const id = '0123456789abcdef'
const publish = (synthesis) =>
  publicPage({}, [{ id: 'q', author: 'You', text: 'Hi', time: 1 }], synthesis, { id: 'ada', name: 'Ada' }, new Set()).synthesis
const forget = (text) => withoutCopies({ text }, id).text
const summary = (snippet) => safeSources([{ url: 'https://a.example', title: 'A', snippet }])[0].snippet

// Each of these took longer than 5 seconds when the time grew with the square of the length.
test('text made to be slow is read in one pass', () => {
  const long = (part, size = 300_000) => part.repeat(size / part.length)
  const slow = {
    'pictures, when publishing': () => publish(long('![')),
    'pictures, when deleting a file': () => forget(long('![a')),
    'tags in a search result': () => summary(long('<')),
    'maths that never ends': () => ['\\[', '\\(', '\\\\[', '\\begin{align}'].forEach((sign) => notionMaths(long(sign))),
    'commands in spaced maths': () => notionMaths('$ ' + long('\\a')),
    'spaces in maths': () => notionMaths('$$x' + long(' ') + 'x$$'),
  }
  for (const [name, run] of Object.entries(slow)) {
    const start = performance.now()
    run()
    assert.ok(performance.now() - start < 2000, name)
  }
})

test('and means what it did', () => {
  const picture = `![A [small dog](images/${id})`
  assert.equal(forget('Before ' + picture + ' after'), 'Before  after')
  assert.equal(publish('Before ' + picture + ' after'), 'Before  after', 'a photo that is not in the chat')
  assert.equal(forget('![Other](images/fedcba9876543210)'), '![Other](images/fedcba9876543210)')
  assert.equal(summary('A <b>bold</b> claim, 1 < 2'), 'A bold claim, 1 < 2')
  assert.equal(notionMaths('So $ \\frac{a}{b} $ holds'), 'So $\\frac{a}{b}$ holds')
  assert.equal(notionMaths('\\[\n  a +\n  b\n\\]'), '\n$$\na + b\n$$\n')
  assert.equal(notionMaths('\\[a \\\\[4pt] b\\]'), '\n$$\na \\\\[4pt] b\n$$\n', 'a taller line break')
  assert.match(
    notionMaths('\\begin{align}\\begin{cases}a\\end{cases}\\end{align}'),
    /\$\$\n\\begin\{align\}\\begin\{cases\}a\\end\{cases\}\\end\{align\}\n\$\$/,
  )
})
