import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { buildPrompt } from '../core/prompt.ts'
import { freshSession } from '../src/workspace.js'

// AI Act Art 50(1): every model reply is labelled as AI in visible text that
// screen readers also read, whatever handle the user gave the model.
// Sighted users see "AI"; screen readers skip it and read ", AI model" instead ("Sarah, AI model").
const label = /<span aria-hidden="true">AI<\/span><span class="sr-only">, AI model<\/span>/g
const besideHandle = (name) => new RegExp('<b>' + name + '</b><span[^>]*><span aria-hidden="true">AI</span>')
const disclose = 'If anyone asks whether you are a person, say you are an AI model.'

async function render(t, messages, steps = new Map()) {
  const vite = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  const { Transcript } = await vite.ssrLoadModule('/src/components/Transcript.tsx')
  const store = {
    session: { messages, team: [], context: {}, roles: {}, versions: [] },
    db: { user: 'owner', name: 'Ada Owner', timestamps: false },
    active: { steps },
    comparing: new Set(),
    watchStream: () => () => {},
  }
  return renderToStaticMarkup(createElement(Transcript, { store }))
}
const turn = (fields) => ({ id: String(Math.random()), time: 1, text: 'Hello there', ...fields })
const article = (html, id) => html.match(new RegExp('<article[^>]* id="turn-' + id + '".*?</article>'))[0]

test('a model reply shows a visible AI label with an accessible name, even with a human-sounding handle', async (t) => {
  const html = await render(t, [
    turn({ id: 'a', author: 'Sarah', family: 'openai', live: true }),
    turn({ id: 'b', author: 'Claude', family: 'anthropic', role: 'Critic' }),
  ])
  assert.equal(article(html, 'a').match(label)?.length, 1)
  assert.equal(article(html, 'b').match(label)?.length, 1)
  assert.match(article(html, 'a'), besideHandle('Sarah'))
  assert.match(article(html, 'b'), besideHandle('Claude'))
})

test('own, invited and imported messages show no AI label', async (t) => {
  const html = await render(t, [
    turn({ id: 'mine', author: 'You', byId: 'owner' }),
    turn({ id: 'guest', author: 'You', byId: 'ada', by: 'Ada Guest' }),
    turn({ id: 'old', author: 'You' }),
    turn({ id: 'imported', author: 'ChatGPT', family: 'openai', manual: true }),
  ])
  for (const id of ['mine', 'guest', 'old', 'imported']) {
    assert.doesNotMatch(article(html, id), />AI<|AI model/, id)
  }
  assert.match(article(html, 'imported'), /Imported/)
})

test('the streaming reply shows the AI label while it writes', async (t) => {
  const steps = new Map([[0, { index: 0, text: 'Thinking', agent: { handle: 'Sarah', family: 'openai' } }]])
  const html = await render(t, [turn({ id: 'q', author: 'You', byId: 'owner' })], steps)
  const live = html.match(/<article class="message streaming">.*?<\/article>/)[0]
  assert.equal(live.match(label)?.length, 1)
  assert.match(live, besideHandle('Sarah'))
})

test('reply prompts tell the model to say it is AI when asked; synthesis prompts do not', () => {
  const session = freshSession()
  session.messages.push({ id: '1', author: 'You', text: 'Are you a real person?', time: 1 })
  const agent = { handle: 'Sarah', family: 'openai' }
  session.team.push(agent)
  assert.ok(buildPrompt(session, agent, 'reply').includes(disclose))
  assert.ok(!buildPrompt(session, agent, 'synthesis').includes(disclose))
})

// Art 50(5): synthesis drafts and the disagreements list are model-written, so they carry the same label.
// Radix renders dialogs into a portal, which renders nothing on the server, so the test shows the dialog body inline.
const inlineDialog = {
  name: 'inline-dialog',
  enforce: 'pre',
  resolveId: (id) => (id === './ui/dialog' ? '\0inline-dialog' : undefined),
  load: (id) =>
    id === '\0inline-dialog'
      ? 'export function Dialog({ children }) { return children }'
      : undefined,
}
async function load(t, path) {
  const vite = await createServer({
    configFile: false,
    logLevel: 'silent',
    plugins: [inlineDialog],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  return vite.ssrLoadModule(path)
}
const version = (number, tag, extra = {}) => ({ number, tag, text: 'Draft ' + number, time: 1, at: 0, ...extra })
function draftStore(session, active) {
  return {
    unlocked: new Set(),
    session: { ...freshSession(), ...session },
    db: { user: 'owner', library: [] },
    active,
    viewOnly: () => false,
  }
}
async function draft(t, session, active) {
  const { DraftPanel } = await load(t, '/src/components/DraftPanel.tsx')
  return renderToStaticMarkup(createElement(DraftPanel, { store: draftStore(session, active) }))
}
async function history(t, versions) {
  const { Dialogs } = await load(t, '/src/components/Dialogs.tsx')
  const store = { ...draftStore({ versions }), modal: 'history', activeRole: '' }
  return renderToStaticMarkup(createElement(Dialogs, { store }))
}

test('the streaming draft shows the AI label next to "Writing draft…"', async (t) => {
  const html = await draft(t, { messages: [turn({ author: 'You' })] }, { draft: 'First lines' })
  assert.match(html, /<p role="status">Writing draft…\s*<span class="ai-badge"><span aria-hidden="true">AI<\/span><span class="sr-only">, AI model<\/span><\/span><\/p>/)
})

test('a saved synthesis shows the AI label beside its tag, even with a human-sounding handle', async (t) => {
  const html = await draft(t, { versions: [version(1, 'Synthesis · @Sarah')] })
  const title = html.match(/<div class="doc-title">.*?<\/div>/)[0]
  assert.equal(title.match(label)?.length, 1)
  assert.match(title, /<small>Synthesis · @Sarah<\/small><span class="ai-badge">/)
})

test('manual and restored versions show no AI label in the draft panel', async (t) => {
  for (const tag of ['Manual edit', 'Restored v1']) {
    const html = await draft(t, { versions: [version(1, tag)] })
    assert.doesNotMatch(html, />AI<|AI model/, tag)
  }
})

test('version history labels synthesis rows only', async (t) => {
  const html = await history(t, [
    version(1, 'Synthesis · @Sarah'),
    version(2, 'Manual edit'),
    version(3, 'Restored v1'),
  ])
  const row = (n) => html.match(new RegExp('<summary>(?:(?!</summary>).)*v' + n + ' · .*?</summary>'))[0]
  assert.equal(row(1).match(label)?.length, 1)
  assert.match(row(1), /Synthesis · @Sarah\s*<span class="ai-badge">/)
  assert.doesNotMatch(row(2), />AI<|AI model/)
  assert.doesNotMatch(row(3), />AI<|AI model/)
})

test('the disagreements block shows the AI label once, in its heading', async (t) => {
  const html = await draft(t, {
    versions: [version(1, 'Manual edit', { disagreements: ['Price is too high', 'Launch date is unclear'] })],
  })
  const block = html.match(/<aside class="disagreements".*?<\/aside>/)[0]
  assert.equal(block.match(label)?.length, 1)
  assert.match(block, /<h3[^>]*>Open disagreements\s*<span class="ai-badge">/)
})

// A rewrite of an existing draft waits as a proposal. Its tracked changes are model-written,
// so the review head labels the model as AI even when there is no disagreements box.
async function review(t, proposal) {
  const { Review } = await load(t, '/src/components/Review.tsx')
  const store = draftStore({ versions: [version(1, 'Manual edit')], proposal: { ...version(2, ''), ...proposal } })
  return renderToStaticMarkup(createElement(Review, { store }))
}

test('a proposal with no disagreements shows the AI label next to the model handle', async (t) => {
  for (const tag of ['Synthesis · @Sarah', 'Synthesis · @Sarah · Simulated']) {
    const html = await review(t, { tag, disagreements: [] })
    const head = html.match(/<div class="review-head">.*?<\/div>/)[0]
    assert.equal(head.match(label)?.length, 1, tag)
    assert.match(head, /from @Sarah(?: · Simulated)? <span class="ai-badge">/, tag)
    assert.doesNotMatch(html, /<aside/, tag)
  }
})

test('the disagreements box takes its name from its heading', async (t) => {
  const html = await review(t, { tag: 'Synthesis · @Sarah', disagreements: ['Price is too high'] })
  const id = html.match(/<aside class="disagreements" aria-labelledby="([^"]+)">/)?.[1]
  assert.ok(id, 'aside is named by aria-labelledby')
  assert.doesNotMatch(html, /aria-label="Open disagreements"/)
  assert.match(html, new RegExp('<h3 id="' + id + '">Open disagreements'))
})
