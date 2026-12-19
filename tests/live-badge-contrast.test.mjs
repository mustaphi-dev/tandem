import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// WCAG 2.2 SC 1.4.3: the live badge is 0.8rem text, so it needs 4.5:1 on the
// surfaces it sits on, in both themes. Relative luminance as defined in WCAG 2.2;
// for 8-bit colours it gives the same ratios as
// .claude/skills/design-system/references/check_contrast.py.
const css = (file) => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
const block = (text, selector) => text.slice(text.indexOf(selector)).match(/\{([^}]*)\}/)[1]
function token(body, name) {
  const hex = body.match(new RegExp('--' + name + '\\s*:\\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\s*;'))?.[1]
  return hex && '#' + (hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex)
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

const themes = {
  light: block(css('style.css'), ':root'),
  dark: block(css('theme.css'), "[data-theme='dark']"),
}

for (const [theme, body] of Object.entries(themes)) {
  for (const surface of ['paper', 'bg']) {
    test(`--live reaches 4.5:1 on --${surface} in the ${theme} theme`, () => {
      const fg = token(body, 'live')
      const bg = token(body, surface)
      assert.ok(fg, `--live is missing from the ${theme} theme`)
      assert.ok(bg, `--${surface} is missing from the ${theme} theme`)
      const r = ratio(fg, bg)
      assert.ok(r >= 4.5, `${fg} on ${bg} is ${r.toFixed(2)}:1`)
    })
  }
}

test('.live-badge takes its colour from the --live token', () => {
  const rule = css('team.css').match(/\.live-badge\{([^}]*)\}/)[1]
  assert.match(rule, /color:var\(--live\)/)
  assert.doesNotMatch(rule, /#[0-9a-fA-F]{3,8}/)
})
