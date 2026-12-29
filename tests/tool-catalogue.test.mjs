import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { toolGroups } from '../src/tool-catalogue.ts'

test('every tool is listed once, says what it would do and has a logo', () => {
  const tools = toolGroups.flatMap((g) => g.tools)
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length)
  assert.ok(tools.every((t) => t.use))
  for (const t of tools.filter((t) => !t.path)) {
    const file = t.name.toLowerCase().replace(/[^a-z0-9]/g, '') + '.svg'
    assert.ok(existsSync(new URL('../src/tool-logos/' + file, import.meta.url)), t.name)
  }
})
