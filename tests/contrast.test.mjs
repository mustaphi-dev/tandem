import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

// Colours live in two token blocks: :root (style.css) and [data-theme='dark'] (theme.css).
// This checks every text and background pair the workspace uses, in each theme, against
// WCAG 2.2 SC 1.4.3 (4.5:1) and SC 1.4.11 (3:1), and that components only use the tokens.
const src = (file) =>
  readFileSync(new URL('../src/' + file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

function rules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.replace(/\s+/g, ' ').trim(),
    decls: Object.fromEntries(
      [...body.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)].map(([, name, value]) => [name, value.trim()]),
    ),
  }))
}
const theme = rules(src('theme.css'))
const block = (list, selector) => {
  const found = list.find((r) => r.selector === selector)
  assert.ok(found, 'missing rule: ' + selector)
  return found.decls
}
const DARK = "[data-theme='dark']"
const light = block(rules(src('style.css')), ':root')
const dark = { ...light, ...block(theme, DARK) }
const raised = theme.find((r) => r.selector.includes('.action-menu'))
const startScreen = { ...dark, ...block(theme, DARK + ' :is(#welcome, .auth-page)') }

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
function check(place, tokens, pairs) {
  for (const [fg, bg, min = 4.5] of pairs) {
    test(`--${fg} on --${bg} reaches ${min}:1 (${place})`, () => {
      const [a, b] = [tokens['--' + fg], tokens['--' + bg]]
      for (const value of [a, b]) assert.match(value || '', /^#[0-9a-f]{6}$/i, `${fg} ${a} on ${bg} ${b}`)
      assert.ok(ratio(a, b) >= min, `${a} on ${b} is ${ratio(a, b).toFixed(2)}:1`)
    })
  }
}

const surfaces = ['paper', 'bg', 'raised', 'field']
const pairs = [
  // Body text, notes, placeholders, sidebar headings and importer text.
  ...surfaces.flatMap((s) => [
    ['ink', s],
    ['text', s],
    ['muted', s],
  ]),
  // Highlighted rows, segmented controls, chips and the person's own messages.
  ['ink', 'hover'],
  ['ink', 'active'],
  ['ink', 'bubble'],
  ['text', 'hover'],
  ['muted', 'hover'],
  // Links, the live status and the "Match" label on a ticked or unticked message.
  ['link', 'paper'],
  ['link', 'raised'],
  ['live', 'paper'],
  ['live', 'bg'],
  ['warn-text', 'raised'],
  ['warn-text', 'bg'],
  // Errors, the delete button, mentions and filled buttons.
  ['danger', 'danger-bg'],
  ['danger', 'paper'],
  ['danger', 'raised'],
  ['accent-ink', 'lav'],
  ['on-primary', 'primary'],
  ['on-primary', 'primary-hover'],
  ['on-accent', 'accent'],
  ['on-accent', 'accent-hover'],
  // Accepted and rejected changes.
  ['ink', 'added-bg'],
  ['ink', 'removed-bg'],
  // Not text: field edges, focus rings and the filled switch.
  ...surfaces.map((s) => ['field-line', s, 3]),
  ['focus', 'paper', 3],
  ['focus', 'raised', 3],
  ['focus', 'bg', 3],
  ['accent', 'paper', 3],
]
check('light', light, pairs)
check('dark', dark, pairs)
check('dark, raised surfaces', { ...dark, ...raised.decls }, [
  ['ink', 'hover'],
  ['ink', 'active'],
  ['ink', 'segment'],
  ['muted', 'hover'],
])
check('dark start screen', startScreen, [
  ['ink', 'raised'],
  ['muted', 'raised'],
  ['ink', 'hover'],
  ['muted', 'hover'],
])

test('the delete button text reaches 4.5:1 in both states', () => {
  for (const fill of ['--danger-fill', '--danger-fill-hover']) assert.ok(ratio('#ffffff', light[fill]) >= 4.5)
})

test('workspace styles use the tokens, not their own colours', () => {
  const files = [
    ...['style', 'split', 'editor', 'team', 'integrations', 'imports/import'].map((f) => f + '.css'),
    ...readdirSync(new URL('../src/components/', import.meta.url))
      .filter((f) => f.endsWith('.css') && f !== 'auth.css') // The sign-in page has its own look.
      .map((f) => 'components/' + f),
  ]
  for (const file of files) {
    for (const { selector, decls } of rules(src(file))) {
      if (selector === ':root' || selector === '::selection') continue
      for (const [name, value] of Object.entries(decls)) {
        // White on a fixed dark or accent fill is the same in both themes.
        assert.doesNotMatch(value, /#(?!ffffff\b)[0-9a-f]{3,8}\b/i, `${file}: ${selector} { ${name}: ${value} }`)
      }
    }
  }
})

test('the main surfaces take their text and fill from the tokens', () => {
  const find = (file, selector, prop) =>
    rules(src(file)).findLast((r) => r.selector.split(/, ?/).includes(selector) && r.decls[prop])?.decls[prop]
  for (const [file, selector, prop, value] of [
    ['style.css', 'dialog', 'background', 'var(--raised)'],
    ['style.css', 'dialog', 'color', 'var(--ink)'],
    ['style.css', 'textarea', 'background', 'var(--field)'],
    ['style.css', 'textarea::placeholder', 'color', 'var(--muted)'],
    ['style.css', 'textarea::placeholder', 'opacity', '1'],
    ['style.css', '#history h2 button', 'color', 'var(--muted)'],
    ['style.css', '.live-badge', 'color', 'var(--live)'],
    ['imports/import.css', '.importer .import-error', 'color', 'var(--danger)'],
    ['imports/import.css', '.importer .import-error', 'background', 'var(--danger-bg)'],
    ['imports/import.css', '.review-by .match', 'color', 'var(--warn-text)'],
    ['imports/import.css', '.turn-text', 'color', 'var(--text)'],
    ['imports/import.css', '#duplicates', 'color', 'var(--warn-text)'],
    ['team.css', "#mentions button[aria-selected='true']", 'background', 'var(--hover)'],
    ['team.css', '#mentions button:hover', 'background', 'var(--hover)'],
    ['style.css', '.writebox:has(#input:focus)', 'border-color', 'var(--ink)'],
    ['welcome.css', '.idea-box:has(textarea:focus)', 'border-color', 'var(--ink)'],
    ['components/auth.css', '.auth-field input:focus', 'border-color', 'var(--ink)'],
    ['team.css', '#mentions.commands .command-note', 'color', 'var(--muted)'],
    ['team.css', '#mentions .truncate', 'color', 'var(--muted)'],
  ])
    assert.equal(find(file, selector, prop), value, `${file} ${selector} ${prop}`)
})

test('the importer error keeps its red over the dialog paragraph colour', () => {
  // `.modal-body p:where(...)` is one class and one element; `.importer .import-error` is two classes.
  assert.match(src('style.css'), /\.modal-body p:where\(/)
  assert.match(src('imports/import.css'), /\.importer \.import-error \{/)
})

test('theme.css loads after every other stylesheet', () => {
  const main = src('main.tsx')
  const last = main.lastIndexOf(".css'")
  assert.ok(main.lastIndexOf("'./theme.css'") + "'./theme".length === last)
})
