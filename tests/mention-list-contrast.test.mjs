import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// WCAG 2.2 SC 1.4.3: in a highlighted row of the @mention list (the keyboard-selected row and the
// row under the mouse), the handle and the muted account line both need 4.5:1 on the row's
// background in both themes (#115). Same luminance formula as tests/command-list-contrast.test.mjs.
const css = (file) => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
const team = css('team.css')
const theme = css('theme.css')
const style = css('style.css')
const rule = (text, selector) => {
  const at = text.indexOf(selector)
  assert.ok(at >= 0, 'missing rule: ' + selector)
  return text.slice(at).match(/\{([^}]*)\}/)[1]
}
const prop = (body, name) => body.match(new RegExp('(?:^|;|\\s)' + name + '\\s*:\\s*([^;]+)'))?.[1].trim()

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
const resolve = (value, tokens) => (value.startsWith('var(') ? prop(tokens, value.slice(4, -1)) : value)

// The @mention list only shows in the composer, so the start screen's light tokens never apply.
const tokens = { light: rule(style, ':root{'), dark: rule(theme, "[data-theme='dark'] {") }
const highlighted = rule(team, '#mentions button:is([aria-selected=true],:hover) .truncate{')
const selectedLight = rule(team, '#mentions button[aria-selected=true]{')
const selectedDark = rule(theme, "[data-theme='dark'] #mentions button[aria-selected='true'] {")
// A hovered row takes its text colour from the shared button:hover rule in style.css.
const hover = {
  color: prop(rule(style, 'button:hover:not(:disabled),button.opened{'), 'color'),
  background: prop(rule(team, '#mentions button:hover{'), 'background'),
}
const rows = [
  ['selected', 'light', { color: prop(selectedLight, 'color'), background: prop(selectedLight, 'background') }],
  ['selected', 'dark', { color: prop(selectedDark, 'color'), background: prop(selectedDark, 'background') }],
  ['hovered', 'light', hover],
  ['hovered', 'dark', hover],
]
for (const [state, place, row] of rows) {
  const account = prop(highlighted, 'color') === 'inherit' ? row.color : prop(highlighted, 'color')
  for (const [part, colour] of [
    ['handle', row.color],
    ['account line', account],
  ]) {
    test(`${state} @mention row ${part} reaches 4.5:1 (${place})`, () => {
      const fg = resolve(colour, tokens[place])
      const bg = resolve(row.background, tokens[place])
      assert.match(fg, /^#[0-9a-f]{6}$/i, `${state} ${place} colour ${fg}`)
      assert.match(bg, /^#[0-9a-f]{6}$/i, `${state} ${place} background ${bg}`)
      const r = ratio(fg, bg)
      assert.ok(r >= 4.5, `${fg} on ${bg} is ${r.toFixed(2)}:1`)
    })
  }
}
