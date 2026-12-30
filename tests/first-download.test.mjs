import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'vite'

test('the first download leaves out the workspace, the Markdown reader and the chart library', async () => {
  const { output } = await build({ logLevel: 'error', build: { write: false } })
  const entry = output.find((file) => file.isEntry)
  const files = [entry.fileName, ...entry.imports]
  const modules = output
    .filter((file) => files.includes(file.fileName))
    .flatMap((file) => file.moduleIds)
  assert.ok(modules.some((id) => id.endsWith('/src/components/Welcome.tsx')))
  for (const heavy of [
    '/src/App.tsx',
    '/src/store.ts',
    '/node_modules/recharts/',
    '/node_modules/micromark/',
    '/node_modules/katex/',
  ])
    assert.ok(!modules.some((id) => id.includes(heavy)), heavy)
  // The styles stay in the first file, in one fixed order.
  const css = output.filter((file) => file.fileName.endsWith('.css')).map((file) => file.fileName)
  assert.equal(css.filter((name) => /\/index-/.test(name)).length, 1)
  // KaTeX's own file styles only equations and arrives with the first one.
  assert.deepEqual(
    css.filter((name) => !/\/(index|CodeEditor|katex)-/.test(name)),
    [],
  )
})
