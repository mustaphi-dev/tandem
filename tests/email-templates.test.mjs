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

test('the recovery cable is one even cord, not the old loop', () => {
  assert.doesNotMatch(stations, /M-37 61C-56 61-84 66-84 51/)
  assert.match(stations, /M-22 29C-8 34 12 34 28 27C38 22 46 18 54 16/)
  assert.match(stations, /function Cord/)
  assert.match(stations, /<Cord plug \/>/)
})
