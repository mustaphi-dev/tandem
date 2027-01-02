import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { toolGroups } from '../src/tool-catalogue.ts'
import { tools as shown } from '../src/landing/tools.ts'

test('every tool is listed once, says what it would do and has a logo', () => {
  const tools = toolGroups.flatMap((g) => g.tools)
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length)
  assert.ok(tools.every((t) => t.use))
  for (const t of tools.filter((t) => !t.path)) {
    const file = t.name.toLowerCase().replace(/[^a-z0-9]/g, '') + '.svg'
    assert.ok(existsSync(new URL('../src/tool-logos/' + file, import.meta.url)), t.name)
  }
})

test('the landing page shows every tool that works, and no other', () => {
  const working = toolGroups.flatMap((g) => g.tools).filter((t) => t.id)
  assert.deepEqual(shown.map((t) => t.name).sort(), working.map((t) => t.name).sort())
})
