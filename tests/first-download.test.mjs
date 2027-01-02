import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'vite'

test('the landing page and sign-in leave out the workspace, the Markdown reader and the chart library', async () => {
  const { output } = await build({ logLevel: 'error', build: { write: false } })
  // Everything one page needs before it shows: its own file and all that file imports.
  const load = (source) => {
    const files = new Set()
    const add = (file) => {
      if (files.has(file)) return
      files.add(file)
      for (const name of file.imports) add(output.find((other) => other.fileName === name))
    }
    add(output.find((file) => file.moduleIds?.some((id) => id.endsWith(source))))
    return [...files].flatMap((file) => file.moduleIds)
  }
  const landing = load('/src/landing/main.tsx')
  const signIn = load('/src/main.tsx')
  assert.ok(landing.some((id) => id.endsWith('/src/landing/Hero.tsx')))
  assert.ok(signIn.some((id) => id.endsWith('/src/components/AuthPage.tsx')))
  for (const heavy of [
    '/src/App.tsx',
    '/src/store.ts',
    '/node_modules/recharts/',
    '/node_modules/micromark/',
    '/node_modules/katex/',
  ])
    for (const page of [load('/index.html'), landing, signIn])
      assert.ok(!page.some((id) => id.includes(heavy)), heavy)
  assert.ok(!landing.some((id) => id.endsWith('/src/components/AuthPage.tsx')))
  // Each page's styles are in one file, in one fixed order.
  const css = output.filter((file) => file.fileName.endsWith('.css')).map((file) => file.fileName)
  assert.equal(css.filter((name) => /\/main-/.test(name)).length, 2)
  // KaTeX's own file styles only equations and arrives with the first one.
  assert.deepEqual(
    css.filter((name) => !/\/(main|CodeEditor|katex)-/.test(name)),
    [],
  )
})
