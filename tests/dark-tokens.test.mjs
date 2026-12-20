import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Dark-mode colour tokens (issue #106): --link and --warn-text in both themes,
// red error text in the importer, and a readable placeholder on every input.
const src = (file) => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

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

// Top-level rules only; @media blocks are dropped.
function rules(css) {
  const flat = strip(css).replace(/@media[^{]*\{([^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
  return [...flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selectors: splitTop(selector.replace(/\s+/g, ' ').trim()),
    decls: Object.fromEntries(
      body
        .split(';')
        .map((d) => d.split(':').map((s) => s.trim()))
        .filter(([k, v]) => k && v)
        .map(([k, ...v]) => [k, v.join(':')]),
    ),
  }))
}

// Selectors Level 4 specificity as [ids, classes, elements]. :is/:not/:has take
// their most specific argument; :where counts nothing.
function specificity(selector) {
  let s = [0, 0, 0]
  let rest = ''
  for (let i = 0; i < selector.length; i++) {
    const fn = selector.slice(i).match(/^:(is|not|has|where)\(/)
    if (!fn) {
      rest += selector[i]
      continue
    }
    let depth = 1
    let j = i + fn[0].length
    for (; depth; j++) depth += selector[j] === '(' ? 1 : selector[j] === ')' ? -1 : 0
    if (fn[1] !== 'where') {
      const inner = splitTop(selector.slice(i + fn[0].length, j - 1)).map(specificity).sort(compare).at(-1)
      s = s.map((n, k) => n + inner[k])
    }
    rest += ' '
    i = j - 1
  }
  const count = (re, k) => {
    rest = rest.replace(re, () => (s[k]++, ' '))
  }
  count(/\[[^\]]*\]/g, 1)
  count(/#[\w-]+/g, 0)
  count(/\.[\w-]+/g, 1)
  count(/::[\w-]+/g, 2)
  count(/:[\w-]+/g, 1)
  count(/[a-z][\w-]*/gi, 2)
  return s
}
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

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

const DARK = "[data-theme='dark']"
const theme = rules(src('theme.css'))
const light = rules(src('style.css')).find((r) => r.selectors.includes(':root')).decls
const dark = { ...light, ...theme.find((r) => r.selectors.includes(DARK)).decls }
const resolve = (value, tokens) => value.replace(/^var\((--[\w-]+)\)$/, (_, name) => tokens[name])
const darkRule = (selector) => theme.findLast((r) => r.selectors.includes(selector))

test('--link and --warn-text exist in both themes', () => {
  // The light values are the colours import.css used before, so light mode keeps them.
  assert.equal(light['--link'], '#6746df')
  assert.equal(light['--warn-text'], '#8d611b')
  assert.match(dark['--link'], /^#[0-9a-f]{6}$/i)
  assert.match(dark['--warn-text'], /^#[0-9a-f]{6}$/i)
  assert.notEqual(dark['--link'], light['--link'])
  assert.notEqual(dark['--warn-text'], light['--warn-text'])
})

test('the raw link and warning colours are replaced by the tokens', () => {
  const darkBody = strip(src('theme.css')).replace(/--(link|warn-text):[^;]+;/g, '')
  for (const raw of [dark['--link'], dark['--warn-text']]) assert.ok(!darkBody.includes(raw), `${raw} still in theme.css`)
  const importer = strip(src('imports/import.css'))
  for (const raw of ['#6746df', '#8d611b', '#8b611b']) assert.ok(!importer.includes(raw), `${raw} still in import.css`)
  assert.match(importer, /\.importer \.labels a,\.export-guides a\{color:var\(--link\)/)
  assert.match(importer, /\.review-by \.match\{[^}]*color:var\(--warn-text\)/)
  assert.match(importer, /#duplicates\{[^}]*color:var\(--warn-text\)/)
})

// Where each token is used: link text on dialogs (4.5:1), the filter's focus
// border on an input (3:1 for non-text, SC 1.4.11), and the Match label on a
// dialog or an unticked message (4.5:1).
for (const [token, bg, min] of [
  ['--link', '--paper', 4.5],
  ['--link', '--field', 3],
  ['--warn-text', '--paper', 4.5],
  ['--warn-text', '--field', 4.5],
]) {
  test(`dark ${token} on ${bg} reaches ${min}:1`, () => {
    const r = ratio(dark[token], dark[bg])
    assert.ok(r >= min, `${token} ${dark[token]} on ${bg} ${dark[bg]} is ${r.toFixed(2)}:1`)
  })
}

test('the #history h2 ID selector no longer shares an :is() list', () => {
  const ids = theme.flatMap((r) => r.selectors).filter((s) => /:is\([^)]*#history/.test(s))
  assert.deepEqual(ids, [])
  assert.equal(resolve(darkRule(`${DARK} #history h2`).decls.color, dark), dark['--muted'])
})

test('dark importer error text is red on its red box, and outranks the dialog paragraph rule', () => {
  const selector = `${DARK} .importer .import-error`
  const { color, background } = darkRule(selector).decls
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
  assert.ok(r > g + 40 && r > b + 40, `${color} is not red`)
  assert.ok(ratio(color, background) >= 4.5, `${color} on ${background} is ${ratio(color, background).toFixed(2)}:1`)
  const paragraph = theme
    .flatMap((rule) => rule.selectors.filter(() => rule.decls.color))
    .filter((s) => s.startsWith(DARK) && /(^|[\s(,])\.modal-body p([\s),]|$)/.test(s))
  assert.ok(paragraph.length, 'no dark .modal-body p rule found')
  for (const s of paragraph) {
    assert.ok(compare(specificity(selector), specificity(s)) > 0, `${s} outranks the error rule`)
  }
})

test('every input and text area gets a dark placeholder at 4.5:1 or more', () => {
  const rule = darkRule(`${DARK} :is(input, textarea)::placeholder`)
  assert.ok(rule.selectors.includes(`${DARK} #input::placeholder`))
  assert.equal(rule.decls.opacity, '1') // Firefox dims placeholders by default.
  const color = resolve(rule.decls.color, dark)
  for (const bg of ['--field', '--paper']) {
    const r = ratio(color, dark[bg])
    assert.ok(r >= 4.5, `placeholder ${color} on ${bg} ${dark[bg]} is ${r.toFixed(2)}:1`)
  }
})

test('the dark placeholder rule is not outranked by a light placeholder rule', () => {
  const files = ['style.css', 'integrations.css', 'components/auth.css']
  const lightSelectors = files.flatMap((f) => rules(src(f)).flatMap((r) => r.selectors)).filter((s) => s.includes('::placeholder'))
  assert.ok(lightSelectors.length >= 3)
  const generic = specificity(`${DARK} :is(input, textarea)::placeholder`)
  const composer = specificity(`${DARK} #input::placeholder`)
  for (const s of lightSelectors) {
    const mine = s.includes('#input') ? composer : generic
    // Ties go to theme.css, which main.tsx imports after the other style sheets.
    assert.ok(compare(mine, specificity(s)) >= 0, `${s} outranks the dark placeholder`)
  }
  const main = src('main.tsx')
  for (const before of ["'./style.css'", "'./integrations.css'", "'./components/AuthPage'"]) {
    assert.ok(main.indexOf(before) < main.indexOf("'./theme.css'"), `${before} loads after theme.css`)
  }
})

test('specificity helper matches known values', () => {
  assert.deepEqual(specificity(`${DARK} :is(.navitem svg, #history h2)`), [1, 1, 1])
  assert.deepEqual(specificity(`${DARK} :is(.navitem svg, .modal-body p)`), [0, 2, 1])
  assert.deepEqual(specificity('.model-search input::placeholder'), [0, 1, 2])
  assert.deepEqual(specificity('#input::placeholder'), [1, 0, 1])
  assert.deepEqual(specificity(':where(.a #b) p'), [0, 0, 1])
})
