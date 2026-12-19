import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { accountName } from '../src/openrouter.ts'

test('new OpenRouter accounts get a unique default name', () => {
  const named = (...names) => names.map((name) => ({ name }))
  assert.equal(accountName([]), 'OpenRouter')
  assert.equal(accountName(named('Tandem')), 'OpenRouter')
  assert.equal(accountName(named('Tandem', 'OpenRouter')), 'OpenRouter 2')
  assert.equal(accountName(named('OpenRouter', 'OpenRouter 2')), 'OpenRouter 3')
  assert.equal(accountName(named('openrouter', 'OPENROUTER 2')), 'OpenRouter 3')
  assert.equal(accountName(named('OpenRouter 2')), 'OpenRouter')
})

test('the OpenRouter connection shows in a production build without tandem.dev', async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: () => null, setItem() {}, removeItem() {} },
    configurable: true,
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  })
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
    define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true' },
  })
  t.after(() => vite.close())
  const { Integrations } = await vite.ssrLoadModule('/src/components/Integrations.tsx')
  const store = (page) => ({
    page,
    db: { accounts: [], library: { team: [], roles: {} } },
  })
  const explore = renderToStaticMarkup(createElement(Integrations, { store: store('integrations') }))
  assert.match(explore, /<button[^>]*>Accounts<\/button>/)
  assert.match(explore, />Connect account<\/button>/)
  const accounts = renderToStaticMarkup(createElement(Integrations, { store: store('accounts') }))
  assert.match(accounts, />Connect OpenRouter<\/button>/)
  assert.doesNotMatch(accounts, /name="name"|Account name/)
  assert.match(accounts, /go to OpenRouter and the model’s provider, and OpenRouter bills/)
  const { SettingsPage } = await vite.ssrLoadModule('/src/components/SettingsPage.tsx')
  const settings = renderToStaticMarkup(
    createElement(SettingsPage, {
      store: {
        db: {
          accounts: [],
          library: { team: [], roles: {} },
          defaults: { lead: '', mode: 'Parallel', format: '' },
        },
        preferences: {},
        session: {},
      },
    }),
  )
  assert.match(settings, /Model accounts/)
  assert.match(settings, /aria-label="Connect account"/)
})
