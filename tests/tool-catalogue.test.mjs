import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { toolGroups } from '../src/tool-catalogue.ts'

test('every tool is listed once, says what it would do and has a logo', () => {
  const tools = toolGroups.flatMap((g) => g.tools)
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length)
  assert.ok(tools.every((t) => t.use))
  const drawn = readFileSync(new URL('../src/components/Tools.tsx', import.meta.url), 'utf8')
  for (const t of tools.filter((t) => !t.path && t.name !== 'GitHub'))
    assert.ok(drawn.includes(`'${t.name}'`), t.name)
})
