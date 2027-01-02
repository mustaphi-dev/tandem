import test from 'node:test'
import assert from 'node:assert/strict'
import { isLanding } from '../src/routes.ts'

test('visitors see the landing page, except on links into the app', () => {
  for (const hash of ['', '#', '#top', '#anything']) assert.ok(isLanding(hash), hash)
  for (const hash of ['#workspace', '#signup', '#settings', '#join=abc', '#read=' + 'a'.repeat(24)])
    assert.ok(!isLanding(hash), hash)
  assert.ok(!isLanding('', '?token=reset'), 'a password reset link')
  assert.ok(isLanding('', '?ref=news'))
})
