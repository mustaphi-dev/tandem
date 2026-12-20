import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// WCAG 2.2 SC 1.4.3: the description in the highlighted row of the slash command list is
// 0.86rem text, so it needs 4.5:1 on the row's background in every place the list shows (#110).
const css = (file) => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
const team = css('team.css')
const theme = css('theme.css')
const rule = (text, selector) => text.slice(text.indexOf(selector + '{')).match(/\{([^}]*)\}/)[1]
const block = (text, selector) => text.slice(text.indexOf(selector + ' {')).match(/\{([^}]*)\}/)[1]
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

// The description's own colour, or the row's when it inherits.
const selectedNote = team.includes('#mentions.commands button[aria-selected=true] .command-note{')
  ? prop(rule(team, '#mentions.commands button[aria-selected=true] .command-note'), 'color')
  : prop(rule(team, '#mentions.commands .command-note'), 'color')

const selectedLight = rule(team, '#mentions button[aria-selected=true]')
const selectedDark = block(theme, "[data-theme='dark'] #mentions button[aria-selected='true']")
const surfaces = {
  // Workspace composer and the start screen in the light theme.
  light: [selectedLight, rule(css('style.css'), ':root')],
  // Workspace composer in the dark theme.
  dark: [selectedDark, block(theme, "[data-theme='dark']")],
  // The start screen keeps its light tokens inside the dark theme.
  'dark start screen': [selectedDark, block(theme, "[data-theme='dark'] :is(#welcome, .auth-page)")],
}
for (const [name, [row, tokens]] of Object.entries(surfaces)) {
  test(`highlighted row description reaches 4.5:1 (${name})`, () => {
    const fg = resolve(selectedNote === 'inherit' ? prop(row, 'color') : selectedNote, tokens)
    const bg = resolve(prop(row, 'background'), tokens)
    assert.match(fg, /^#[0-9a-f]{6}$/i)
    assert.match(bg, /^#[0-9a-f]{6}$/i)
    const r = ratio(fg, bg)
    assert.ok(r >= 4.5, `${fg} on ${bg} is ${r.toFixed(2)}:1`)
  })
}
