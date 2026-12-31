import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// An iPhone zooms the page when a focused field is under 16px. The Small text size once did that.
test('on a touch screen no text size makes the message box smaller than 16px', () => {
  const css = readFileSync(new URL('../src/components/settings.css', import.meta.url), 'utf8')
  const [, everywhere] = /\n(#workspace\[data-text-size='Small'\][^{]*)\{/.exec(css)
  assert.doesNotMatch(everywhere, /#input|\.bn-editor/)
  assert.match(css, /@media not \(pointer: coarse\) \{\s*#workspace\[data-text-size='Small'\] :is\(\.bn-editor, #input\)/)
  assert.match(css, /#workspace:not\(\[data-text-size='Large'\]\) :is\(#input, \.bn-editor\) \{\s*font-size: 1rem/)
})
