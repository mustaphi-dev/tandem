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
