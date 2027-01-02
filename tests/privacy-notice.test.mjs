import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kept } from '../src/remember.ts'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const notice = readFileSync('public/privacy.html', 'utf8')
const headings = [...notice.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => m[1].trim())

test('the privacy notice has every required section and a last-updated date', () => {
  for (const heading of [
    'Who we are',
    'What we collect and why',
    'Who receives your data',
    'International transfers',
    'How long we keep it',
    'Cookies and browser storage',
    'Your rights',
    'Children',
    'Changes to this notice',
  ])
    assert.ok(headings.includes(heading), heading)
  assert.match(notice, /<h1>Privacy notice<\/h1>/)
  assert.match(notice, /Last updated: /)
})

test('the privacy notice names every recipient and browser storage key', () => {
  for (const name of [
    'Amazon Bedrock',
    'OpenRouter',
    'AWS Amplify',
    'Postgres',
    'Exa',
    'Google',
    'GitHub',
    'Notion',
    'Mustapha Adams',
    'Anyone with a public link',
    'People you invite',
    'Information Commissioner’s Office',
    'United States',
  ])
    assert.ok(notice.includes(name), name)
  for (const key of [
    'tandem_token',
    'tandem.active',
    'tandem.join',
    'tandem.pending',
    'tandem.pendingExtras',
    'tandem.panel',
    'tandem.sidebar',
    'tandem.split.v1',
    'tandem.motion',
    'tandem.theme',
    'tandem.cookies',
  ])
    assert.ok(notice.includes('<code>' + key + '</code>'), key)
})

test('rejecting on the privacy page clears the same items as rejecting in the app', () => {
  const list = /const kept = \[(.*?)\]/.exec(notice)[1].match(/[\w.]+(?=')/g)
  assert.deepEqual(list, kept)
  for (const key of kept) assert.ok(notice.includes('<code>' + key + '</code>'), key)
})

test('the privacy notice says what deletion keeps', () => {
  const start = notice.indexOf('>What deletion keeps</h3>')
  assert.ok(start > 0, 'What deletion keeps')
  const section = notice.slice(start, notice.indexOf('<h2', start))
  assert.match(section, /“Former member”/)
  assert.match(section, /backups/)
  assert.match(section, /href="https:\/\/openrouter\.ai\/keys"/)
  assert.match(section, /internal ID, without your email or anything you wrote/)
})

// ADR-0009: the deletion record may only be kept where the notice says all of this.
test('the privacy notice explains the deletion record and the right to object to it', () => {
  assert.match(notice, /small record for 12 months/)
  assert.match(notice, /longer than 12 months\s+while we look into abuse/)
  assert.match(notice, /href="#object-record"/)
  assert.match(notice, /<h3 id="object-record">Your right to object<\/h3>/)
})

// Owner facts from issue #19. This fails until every one is filled in.
test('the privacy notice has no unanswered owner questions', () => {
  const open = notice.split('{{OWNER:').length - 1
  assert.equal(open, 0, open + ' owner facts from #19 are still missing')
})

test('sign-in and the landing page link to the privacy notice', async (t) => {
  const memory = () => {
    const items = new Map()
    return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) }
  }
  Object.assign(globalThis, {
    location: { hash: '', origin: 'http://localhost' },
    sessionStorage: memory(),
    localStorage: memory(),
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  })
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  const { AuthPage } = await vite.ssrLoadModule('/src/components/AuthPage.tsx')
  const link = /<a[^>]*href="\/privacy\.html"[^>]*>Privacy notice<\/a>/
  assert.match(renderToStaticMarkup(createElement(AuthPage, { onSignedIn() {} })), link)
  // These two need the whole store to render.
  for (const page of ['Welcome', 'SettingsPage'])
    assert.match(readFileSync('src/components/' + page + '.tsx', 'utf8'), /href="\/privacy\.html"/)
})
