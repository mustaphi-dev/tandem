import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const reset = readFileSync(new URL('../email-templates/resetPassword.html', import.meta.url), 'utf8')
const verify = readFileSync(new URL('../email-templates/verification.html', import.meta.url), 'utf8')
const stations = readFileSync(new URL('../src/space/Stations.tsx', import.meta.url), 'utf8')

test('auth emails use the Tandem colours and the required links', () => {
  assert.match(reset, /^\{\{!subject: Reset your Tandem password\}\}/)
  assert.match(verify, /^\{\{!subject: Confirm your Tandem email\}\}/)
  assert.match(reset, /\{\{resetUrl\}\}/)
  assert.match(verify, /\{\{confirmationUrl\}\}/)
  for (const html of [reset, verify]) {
    assert.match(html, /#6846e9/)
    assert.match(html, /#f8f8fb/)
    assert.match(html, /Tandem/)
    assert.doesNotMatch(html, /<img\b/i)
    assert.doesNotMatch(html, /unsubscribe|sale|offer/i)
  }
})

test('the recovery cable runs from each hand down to the floor', () => {
  const cord = stations.match(/function Cord[\s\S]*?\sd="([^"]+)"/)[1]
  const heights = cord
    .match(/[\d.]+/g)
    .map(Number)
    .filter((_, i) => i % 2)
  // The feet stand at about 133 in the 152 tall scene.
  assert.ok(heights[0] < 100, 'starts at the hand')
  assert.ok(heights.at(-1) > 133 && Math.max(...heights) < 150, 'ends on the floor, inside the scene')
  assert.match(stations, /<Cord plug \/>\s*<Cord plug=\{false\} \/>/)
})

test('the recovery arms are drawn behind the bodies, so they never cross a face', () => {
  const scene = stations.slice(stations.indexOf('export function Disconnected'))
  assert.ok(scene.indexOf('<Arms plug={false} />') > 0)
  assert.ok(scene.indexOf('<Arms plug={false} />') < scene.indexOf('<Agent'))
})
