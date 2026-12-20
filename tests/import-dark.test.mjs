import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// The importer is a native <dialog class="wide importer"> (src/imports/dialog.js)
// styled in src/imports/import.css. These tests read the dark-theme rules in
// src/theme.css, fall back to import.css where it uses a token, and check that
// each importer surface gets a dark colour pair that reaches WCAG 2.2 SC 1.4.3
// (4.5:1 for normal text).
const src = (file) => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')

function splitTop(list) {
  const parts = []
  let depth = 0
  let start = 0
  for (let i = 0; i < list.length; i++) {
    if (list[i] === '(') depth++
    else if (list[i] === ')') depth--
    else if (list[i] === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim())
      start = i + 1
    }
  }
  parts.push(list.slice(start).trim())
  return parts
}

// Each dark rule as the plain selectors it targets, so `:is(.dialog, dialog)`
// counts as targeting both `.dialog` and `dialog`.
function parse(css, scope) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => {
    const targets = splitTop(selector.replace(/\s+/g, ' ').trim()).flatMap((one) => {
      if (!scope) return [one]
      if (!one.startsWith(scope)) return []
      const rest = one.slice(scope.length).trim()
      return rest.startsWith(':is(') && rest.endsWith(')') ? splitTop(rest.slice(4, -1)) : [rest]
    })
    const decls = Object.fromEntries(
      body
        .split(';')
        .map((d) => d.split(':').map((s) => s.trim()))
        .filter(([k, v]) => k && v)
        .map(([k, ...v]) => [k, v.join(':')]),
    )
    return { targets, decls }
  })
}
const rules = parse(src('theme.css'), "[data-theme='dark']")
const importer = parse(src('imports/import.css').replace(/@media[^{]*\{([^{}]*\{[^{}]*\})*[^{}]*\}/g, ''))
const lightRoot = parse(src('style.css')).find((r) => r.targets.includes(':root')).decls
const tokens = { ...lightRoot, ...rules.find((r) => r.targets.includes('')).decls }

// The dark rule if there is one, else the import.css rule; var() resolves to the dark token.
function dark(selector, prop) {
  const find = (list) => list.findLast((r) => r.targets.includes(selector) && r.decls[prop])?.decls[prop]
  const value = find(rules) ?? find(importer)
  assert.ok(value, `no dark ${prop} for ${selector}`)
  const hex = value.replace(/^var\((--[\w-]+)\)$/, (_, name) => tokens[name])
  assert.match(hex, /^#([0-9a-f]{3}|[0-9a-f]{6})$/i, `${selector} ${prop} is ${value}`)
  return hex.length === 4 ? '#' + [...hex.slice(1)].map((c) => c + c).join('') : hex
}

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

test('the importer is a native <dialog> element', () => {
  assert.match(src('imports/dialog.js'), /createElement\('dialog'\)/)
  assert.match(src('imports/dialog.js'), /className='wide importer'/)
})

test('the dark theme gives native <dialog> elements the dark surface and text', () => {
  assert.equal(dark('dialog', 'background'), dark('.dialog', 'background'))
  assert.equal(dark('dialog', 'color'), dark('.dialog', 'color'))
  assert.equal(dark('dialog', 'border-color'), dark('.dialog', 'border-color'))
})

const surface = () => dark('dialog', 'background')
const pairs = [
  ['heading, body text and labels', () => dark('dialog', 'color'), surface],
  ['input text', () => dark('textarea', 'color'), () => dark('textarea', 'background')],
  ['placeholder', () => dark(':is(input, textarea)::placeholder', 'color'), () => dark('textarea', 'background')],
  ['support and privacy notes', () => dark('.importer .support', 'color'), surface],
  ['footer status', () => dark('.import-status', 'color'), surface],
  ['share and export links', () => dark('.importer .labels a', 'color'), surface],
  ['already-imported note', () => dark('#duplicates', 'color'), surface],
  ['file drop zone hint', () => tokens['--muted'], () => dark('.importer .drop', 'background')],
  ['source summary', () => dark('.importer .source-summary', 'color'), () => dark('.importer .source-summary', 'background')],
  ['source summary count', () => dark('.source-summary b', 'color'), () => dark('.importer .source-summary', 'background')],
  ['message text', () => dark('.turn-text', 'color'), surface],
  ['unticked message text', () => dark('.review-turn.omitted .turn-text', 'color'), () => dark('.review-turn.omitted', 'background')],
  ['Match label', () => dark('.review-by .match', 'color'), surface],
  ['Match label on an unticked message', () => dark('.review-by .match', 'color'), () => dark('.review-turn.omitted', 'background')],
  ['message time', () => dark('.review-by time', 'color'), surface],
  ['error text', () => dark('.importer .import-error', 'color'), () => dark('.importer .import-error', 'background')],
]

for (const [name, fg, bg] of pairs) {
  test(`dark importer ${name} reaches 4.5:1`, () => {
    const r = ratio(fg(), bg())
    assert.ok(r >= 4.5, `${fg()} on ${bg()} is ${r.toFixed(2)}:1`)
  })
}

// The broad muted rule must not reach the Match label, which sits in .review-by.
test('the dark muted importer rule leaves the Match label alone', () => {
  assert.ok(rules.some((r) => r.targets.includes('.review-turn > small')))
  assert.ok(!rules.some((r) => r.targets.includes('.review-turn small')))
})
