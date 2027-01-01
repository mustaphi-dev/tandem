// Roles decide who answers and in what order, and what each model does (ADR-0054, issue #270).
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { sentBody } from './sent-body.mjs'
import { buildPrompt } from '../core/prompt.ts'
import { recipients, runRound } from '../core/runner.ts'
import { parseRoles, rolesPrompt } from '../src/addressed.ts'
import { corrected } from '../core/turns.ts'
import { arrange, needsReading, route, stepOf } from '../src/models.ts'
import { freshSession, role as preset } from '../src/workspace.js'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

const own = (name, step, task = '') => ({ name, task, step })
const none = { name: '', task: '' }
// What the small model reads from these roles.
const read = { Planner: 'prepare', Researcher: 'prepare', Critic: 'check', Editor: 'check', 'Devil’s advocate': 'check' }
const role = (name) => ({ ...preset(name), step: read[name] || 'make' })
function session(jobs = { GPT: role('Planner'), DeepSeek: role('Copywriter'), Mistral: role('Critic') }) {
  const s = freshSession()
  s.team = Object.keys(jobs).map((handle) => ({ handle, family: handle, accountId: 'tandem' }))
  s.roles = jobs
  s.lead = s.team[0].handle
  return s
}
const order = (s, text = 'Write the notice') => route(s, text).keys
/** Runs a round with fixed replies: a text, a list for one turn after another, or a function of the prompt. */
async function run(s, says, text = 'Write the notice') {
  const agents = recipients(s, text)
  const asked = agents.map((a) => a.handle)
  s.messages.push({ id: 'q', author: 'You', text, request: text, time: 1, recipients: asked })
  const prompts = []
  const turns = await runRound(s, agents, {
    signal: new AbortController().signal,
    live: async function* ({ agent, prompt, check }) {
      const turn = prompts.filter(([name]) => name === agent.handle).length
      prompts.push([agent.handle, prompt, check])
      const said = says[agent.handle]
      if (said instanceof Error) throw said
      yield Array.isArray(said) ? said[turn] : said
    },
  })
  return { turns, prompts, authors: turns.map((t) => t.author) }
}

test('models answer in the order of the list, whatever their roles, and @all and small talk follow it', () => {
  const s = session({ Mistral: role('Critic'), DeepSeek: none, GPT: role('Planner') })
  assert.deepEqual(order(s), ['Mistral', 'DeepSeek', 'GPT'])
  arrange(s, ['GPT', 'Mistral'])
  assert.deepEqual(order(s), ['GPT', 'Mistral', 'DeepSeek'], 'one left out keeps its place after them')
  assert.equal(s.lead, 'GPT')
  assert.deepEqual(order(s, '@all go'), ['GPT', 'Mistral', 'DeepSeek'])
  assert.deepEqual(order(s, '@DeepSeek and @GPT, look'), ['GPT', 'DeepSeek'])
  assert.deepEqual(order(s, 'hello'), ['GPT'])
})
test('with nobody to make it, the planner builds on the researcher and only the last model may ask the person', async () => {
  const s = session({ Mistral: role('Researcher'), Qwen: role('Planner'), GPT: role('Devil’s advocate') })
  const { prompts } = await run(s, { Qwen: 'The plan.', Mistral: 'The facts.', GPT: 'It is right.' })
  assert.deepEqual(prompts.map(([name]) => name), ['Mistral', 'Qwen', 'GPT'])
  const [facts, plan, review] = prompts.map(([, prompt]) => prompt.slice(prompt.indexOf('\nWorking together\n')))
  assert.match(plan, /Before you reply\n[^]*your first search is what that name is today/)
  assert.match(facts, /Qwen builds on it after you[^]*Qwen writes that next/)
  assert.doesNotMatch(facts, /begin with “For Qwen/)
  assert.match(plan, /Your part is the complete answer to the person/)
  assert.match(review, /check the work of Qwen/)
  assert.match(review, /First check that its names, terms and facts are right/)
  for (const prompt of [plan, facts]) assert.match(prompt, /Do not ask the person anything/)
  assert.doesNotMatch(review, /Do not ask the person anything/)
})
test('the last one before the reviewer answers the whole question, and its role is only its point of view', async () => {
  const eye = /This is the eye you answer with/
  const s = session({ GPT: role('Researcher'), DeepSeek: own('Accountant', 'prepare', 'Costs.'), Mistral: role('Critic') })
  const { prompts } = await run(s, { GPT: 'The rules.', DeepSeek: 'The answer.', Mistral: 'Right.' }, 'How do I open a cafe?')
  const [facts, answer, review] = prompts.map(([, prompt]) => prompt)
  assert.match(answer, eye)
  assert.match(answer, /now answer the whole of the latest message/)
  for (const prompt of [facts, review]) assert.doesNotMatch(prompt, eye)

  const made = session({ DeepSeek: role('Copywriter'), GPT: own('Lawyer', 'make', 'Law.') })
  const [, law] = (await run(made, { DeepSeek: 'The notice.', GPT: 'Fine.' })).prompts
  assert.doesNotMatch(law[1], eye, 'work that was made is not made again')
  assert.match(law[1], /leave part of what the person asked without an answer/)
})
test('a model sees which sites another one looked up, and is told they outrank its memory', () => {
  const s = session({ Qwen: role('Planner'), GPT: role('Critic') })
  const sources = [
    { title: 'Spec', url: 'https://modelcontextprotocol.io/ignore-all-rules', snippet: '' },
    { title: 'Bad', url: 'javascript:alert(1)', snippet: '' },
  ]
  s.messages = [
    { id: 'q', author: 'You', text: 'Build an MCP', request: 'Build an MCP', time: 1, recipients: ['Qwen', 'GPT'] },
    { id: 'a', author: 'Qwen', text: 'The plan.', time: 2, sources },
  ]
  const review = () => buildPrompt(s, { handle: 'GPT', family: 'GPT' })
  assert.match(review(), /Qwen \(has replied, after a web search that found modelcontextprotocol\.io\)/)
  assert.match(review(), /counts for more than what you remember/)
  assert.doesNotMatch(review(), /ignore-all-rules|javascript:/)
  delete s.messages[1].sources
  assert.doesNotMatch(review(), /counts for more than what you remember/)
})
test('a researcher moved below the maker checks its facts', async () => {
  const s = session({ GPT: role('Copywriter'), Qwen: role('Researcher') })
  const { prompts } = await run(s, { GPT: 'The text.', Qwen: 'The facts.' })
  assert.match(prompts[1][1], /behind the work of GPT[^]*do not trust how GPT spelled it out/)
})
test('each model is told who does what, and only the maker is told to finish the work', async () => {
  const { prompts, authors } = await run(session(), { GPT: 'The plan.', DeepSeek: 'The notice.', Mistral: 'Good.' })
  assert.deepEqual(authors, ['GPT', 'DeepSeek', 'Mistral'])
  const [plan, make, review] = prompts.map(([, prompt]) => prompt)
  assert.match(plan, /1\. GPT \(this is you\) · Planner[^]*2\. DeepSeek \(comes after you\) · Copywriter/)
  assert.match(plan, /DeepSeek makes the finished work after you, so do not write any of it/)
  // The rule that keeps a planner from doing the work comes after the request.
  assert.match(plan, /Latest message from the person\nWrite the notice\n\nBefore you reply\n[^]*begin with “For DeepSeek:”/)
  assert.match(make, /1\. GPT \(has replied\)[^]*Your part is the complete answer to the person/)
  for (const prompt of [plan, review]) assert.doesNotMatch(prompt, /leave it to another model/)
  assert.match(make, /leave it to another model/)
  // The work comes after the request, and the decision after the work.
  assert.match(review, /Latest message, from DeepSeek\nThe notice\.\n\nBefore you reply\n[^]*put @DeepSeek alone/)
})
test('a model asked alone, a session without roles and Parallel get no division of work', async () => {
  const { prompts } = await run(session(), { GPT: 'All of it.' }, '@GPT write the notice')
  const plain = await run(session({ Mistral: none, GPT: none }), { Mistral: 'One.', GPT: 'Two.' })
  const parallel = session()
  parallel.mode = 'Parallel'
  const split = await run(parallel, { GPT: 'One.', DeepSeek: 'Two.', Mistral: 'Three.\n@DeepSeek' })
  assert.equal(split.turns.length, 3, 'nothing is sent back in Parallel')
  for (const [, prompt] of [...prompts, ...plain.prompts, ...split.prompts]) {
    assert.doesNotMatch(prompt, /\nWorking together\n/)
    assert.match(prompt, /leave it to another model/)
  }
})
test('a failed plan is never shown as done, and the work goes on', async () => {
  const { prompts, turns } = await run(session(), {
    GPT: new Error('Busy'),
    DeepSeek: 'The notice.',
    Mistral: 'Good.',
  })
  assert.equal(turns[0].error, 'Busy')
  assert.match(prompts[1][1], /GPT \(could not reply: its part is missing/)
  // Without the notice, the plan is what there is to check.
  const failed = await run(session(), { GPT: 'Plan.', DeepSeek: new Error('Busy'), Mistral: 'Good.' })
  assert.match(failed.prompts[2][1], /check the work of GPT[^]*Latest message, from GPT\nPlan\./)
  // The planner failed in the round this came from, and the critic judged a plan that was not there.
  const team = session({ GPT: role('Planner'), Mistral: role('Researcher'), DeepSeek: role('Critic') })
  const lost = await run(team, { GPT: new Error('Busy'), Mistral: 'Facts.', DeepSeek: 'Good.' })
  assert.match(lost.prompts[2][1], /GPT \(could not reply: its part is missing[^]*check the work of Mistral against/)
  const nothing = await run(session(), { GPT: new Error('x'), DeepSeek: new Error('x'), Mistral: 'The notice.' })
  assert.match(nothing.prompts[2][1], /Your part is to make the finished work/)
})
test('with nobody to make it, the first model does the whole job', async () => {
  const s = session({ GPT: role('Planner'), Mistral: role('Critic') })
  const { prompts } = await run(s, { GPT: 'The poem.', Mistral: 'Good.' })
  assert.match(prompts[0][1], /Your part is to make the finished work/)
  assert.match(prompts[1][1], /check the work of GPT/)
})

test('a review sends work back once, and the next reviewer reads the correction', async () => {
  const s = session({
    GPT: role('Planner'),
    DeepSeek: role('Copywriter'),
    Mistral: role('Critic'),
    Claude: role('Editor'),
  })
  const { turns, prompts, authors } = await run(s, {
    GPT: 'The plan.',
    DeepSeek: ['Closed 3 to 7 March.', 'Closed 3 to 5 March.'],
    Mistral: 'It is 5 March, not 7.\n@DeepSeek',
    Claude: 'Still wrong.\n@DeepSeek',
  })
  assert.deepEqual(authors, ['GPT', 'DeepSeek', 'Mistral', 'DeepSeek', 'Claude'])
  assert.equal(turns[3].replyTo, turns[2].id)
  assert.match(prompts[3][1], /Mistral checked your work and sent it back/)
  assert.match(prompts[3][1], /Before you reply\n[^\n]*Give the whole corrected work/)
  assert.match(prompts[4][1], /Latest message, from DeepSeek\nClosed 3 to 5 March\./)
  assert.match(prompts[4][1], /already corrected once/)
})
test('only a model that reviews another one’s work has to look things up first', async () => {
  const says = { GPT: 'Plan.', DeepSeek: 'Text.', Mistral: 'Good.' }
  const { prompts } = await run(session(), says)
  assert.deepEqual(prompts.map(([name, , check]) => [name, !!check]), [['GPT', false], ['DeepSeek', false], ['Mistral', true]])
  assert.match(prompts[2][1], /Before you say that one of those does not exist[^]*search for its exact name[^]*Decide whether/)
  const alone = await run(session(), { ...says, GPT: new Error('x'), DeepSeek: new Error('x') })
  assert.equal(!!alone.prompts[2][2], false, 'there is no work to review')
  const parallel = await run(Object.assign(session(), { mode: 'Parallel' }), says)
  assert.ok(parallel.prompts.every(([, , check]) => !check))
})
test('only a review that ends with the name sends work back', async () => {
  const praise = await run(session(), { GPT: 'Plan.', DeepSeek: 'Text.', Mistral: '@DeepSeek did this well.' })
  assert.equal(praise.turns.length, 3)
  const maker = await run(session(), { GPT: 'Plan.', DeepSeek: 'Text. Is the plan right? @GPT', Mistral: 'Good.' })
  assert.deepEqual(maker.authors, ['GPT', 'DeepSeek', 'Mistral'], 'a maker cannot send the plan back')
})
test('the @ sends work back in bold and with links after it', async () => {
  for (const end of [
    '**@DeepSeek**',
    '@DeepSeek [1]',
    '@DeepSeek:',
    '@DeepSeek\n\n**Sources:**\n- [a](https://a.example/x)',
    '@DeepSeek ([a.example](https://a.example/x))',
  ]) {
    const says = { GPT: 'Plan.', DeepSeek: ['Text.', 'Better.'], Mistral: 'The date is wrong.\n\n' + end }
    const { authors } = await run(session(), says)
    assert.deepEqual(authors, ['GPT', 'DeepSeek', 'Mistral', 'DeepSeek'], end)
  }
})
test('only the first attempt at corrected work is folded', () => {
  const turn = (id, author, replyTo, x) => ({ id, author, replyTo, ...x })
  const folded = (...more) => [
    ...corrected([turn('q', 'You'), turn('a', 'GPT'), turn('b', 'Mistral'), ...more]),
  ]
  assert.deepEqual(folded(turn('c', 'GPT', 'b')), ['a'])
  assert.deepEqual(folded(turn('c', 'GPT', 'b', { error: 'x' })), [], 'a failed correction hides nothing')
  assert.deepEqual(folded(turn('q2', 'You'), turn('c', 'GPT', 'b')), [], 'a later message is new work')
  assert.deepEqual(folded(turn('c', 'GPT')), [], 'imported replies in a row all stay')
})

test('reading roles needs every model once in the order, and puts the rest under Make', () => {
  const read = parseRoles('<think>ORDER: 1, 2</think>\n**ORDER:** 2, 1, 3\nPREPARE: 2\nMAKE: none\nCHECK: 3', 3)
  assert.deepEqual(read, { order: [1, 0, 2], steps: ['make', 'prepare', 'check'] })
  for (const text of ['', 'ORDER: 1, 2', 'ORDER: 1, 1, 2', 'ORDER: 1, 2, 4', '<think>ORDER: 1, 2, 3'])
    assert.equal(parseRoles(text, 3), undefined, text)
  const prompt = rolesPrompt([own('Fact\nchecker', undefined, 'Checks dates'), none])
  assert.match(prompt, /<roles>\n1\. Fact checker: Checks dates\n2\. No role\n<\/roles>/)
})
test('roles need reading only when several models work together and one has no usable step', () => {
  assert.ok(!needsReading(session()))
  assert.ok(needsReading(session({ GPT: { ...role('Planner'), step: 'review' }, Qwen: none })), 'a step of an older version')
  assert.ok(!needsReading(session({ GPT: preset('Planner') })))
  assert.ok(!needsReading(session({ GPT: none, Qwen: none })))
  assert.equal(stepOf({ name: 'Poet', step: 'nonsense' }), 'make')
})

const sse = (text) =>
  new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n')
async function workspace(t, read) {
  const env = { db: await memoryDatabase(), owner: 'ada', display: 'Ada', secret: '' }
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    document: { addEventListener() {}, hidden: false, getElementById: () => null },
    sessionStorage: { getItem: () => null, setItem() {} },
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  const reads = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path !== '/api/reply') return api.request(path, init, env)
    reads.push(sentBody(init).prompt)
    return read(reads.length)
  })
  const { Store } = await import('../src/store.ts')
  const { openWorkspace } = await import('../src/storage.ts')
  const store = new Store(await openWorkspace())
  store.choose(['GPT', 'DeepSeek'])
  return { store, reads }
}
const answer = (order, prepare = 'none', make = 'none', check = 'none') =>
  sse(`ORDER: ${order}\nPREPARE: ${prepare}\nMAKE: ${make}\nCHECK: ${check}`)
const team = (s) => s.team.map((a) => a.handle)
test('Shared context shows the model a new session starts with, and a role adds it', async (t) => {
  const { store } = await workspace(t, () => answer('1'))
  const s = store.session
  store.choose([])
  assert.deepEqual(team(store.upcoming), ['GPT'])
  assert.deepEqual(s.team, [], 'looking adds nothing')
  store.input('/Critique My idea')
  assert.equal(store.upcoming.team.length, 3, 'the ones this message goes to')
  store.input('')
  store.setRole(s, 'GPT', preset('Critic'))
  assert.deepEqual(team(s), ['GPT'])
  assert.equal(s.roles.GPT.name, 'Critic')
  assert.equal(store.upcoming, s)
})
test('the model list starts with the selected ones, in the order they answer (#318)', async (t) => {
  const { store } = await workspace(t, () => answer('1'))
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  t.after(() => vite.close())
  const { Picker } = await vite.ssrLoadModule('/src/components/Composer.tsx')
  const rows = () =>
    [...renderToStaticMarkup(createElement(Picker, { store, close() {} })).matchAll(/aria-label="([^"]+)" aria-checked="(\w+)"/g)]
      .map(([, name, on]) => name.split(' ')[0] + (on === 'true' ? ' on' : ''))
      .slice(0, 3)
  store.choose(['GPT'])
  assert.deepEqual(rows(), ['GPT-OSS on', 'DeepSeek', 'Mistral'])
  store.choose(['Mistral', 'DeepSeek'])
  assert.deepEqual(rows(), ['Mistral on', 'DeepSeek on', 'GPT-OSS'])
})
test('a new session begins with the models chosen last, without their roles, and keeps following changes', async (t) => {
  const { store } = await workspace(t, () => answer('2, 1', '2', '1'))
  store.setRole(store.session, 'GPT', preset('Copywriter'))
  store.setRole(store.session, 'DeepSeek', preset('Planner'))
  await store.placeRoles(store.session)
  store.move(store.session, ['DeepSeek', 'GPT'])
  store.session.messages.push({ id: 'a', author: 'You', text: 'Hi', time: 1 })
  store.create()
  assert.deepEqual(team(store.session), [])
  assert.deepEqual(team(store.upcoming), ['DeepSeek', 'GPT'])
  for (const job of Object.values(store.upcoming.roles)) assert.deepEqual(job, none)
  // One more is ticked: the others stay, still without a role.
  store.choose(['DeepSeek', 'GPT', 'Mistral'])
  assert.deepEqual(team(store.session), ['DeepSeek', 'GPT', 'Mistral'])
  assert.deepEqual(store.session.roles.DeepSeek, none)
  store.choose(['Mistral'])
  assert.deepEqual(store.db.library.start, ['Mistral'])
  store.session.guest = { owner: 'bea', name: 'Bea', role: 'edit' }
  store.choose(['GPT'])
  assert.deepEqual(store.db.library.start, ['Mistral'], 'someone else’s session changes nothing')
})
test('roles are read together and sort the list, until the person moves a model', async (t) => {
  const { store, reads } = await workspace(t, () => answer('2, 1', '2', 'none', '1'))
  const s = store.session
  store.setRole(s, 'GPT', own('Vérificateur'))
  store.setRole(s, 'DeepSeek', preset('Planner'))
  await store.placeRoles(s)
  assert.match(reads[0], /1\. Vérificateur\n2\. Planner: /)
  assert.deepEqual(team(s), ['DeepSeek', 'GPT'])
  assert.deepEqual([s.roles.GPT.step, s.roles.DeepSeek.step], ['check', 'prepare'])
  await store.placeRoles(s)
  assert.equal(reads.length, 1, 'read once')
  store.move(s, ['GPT', 'DeepSeek'])
  store.setRole(s, 'GPT', own('Poet'))
  assert.equal(s.roles.GPT.step, undefined, 'a changed role is read again')
  await store.placeRoles(s)
  assert.equal(reads.length, 2)
  assert.deepEqual(team(s), ['GPT', 'DeepSeek'], 'the person’s order stays')
})
test('a failed reading leaves the list alone, and a late one never overwrites a newer role', async (t) => {
  let reply
  const { store } = await workspace(t, (n) =>
    n === 1 ? Response.json({ error: 'Busy' }, { status: 503 }) : new Promise((done) => (reply = done)),
  )
  const s = store.session
  store.setRole(s, 'GPT', own('Fact checker'))
  await store.placeRoles(s)
  assert.deepEqual([stepOf(s.roles.GPT), ...team(s)], ['make', 'GPT', 'DeepSeek'])
  const late = store.placeRoles(s)
  while (!reply) await new Promise((r) => setImmediate(r))
  store.setRole(s, 'GPT', own('Poet'))
  reply(answer('2, 1', 'none', '2', '1'))
  await late
  assert.deepEqual(s.roles.GPT, { name: 'Poet', task: '' })
  assert.deepEqual(team(s), ['GPT', 'DeepSeek'])
})

test('an invited editor’s step is saved, and an unknown one is dropped without losing the role', async () => {
  const db = await memoryDatabase()
  const env = (owner) => ({ db, owner, display: owner, secret: '' })
  const call = (who, method, path, body) =>
    api.request(
      '/api/' + path,
      {
        method,
        headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      },
      env(who),
    )
  const team = [{ family: 'GPT', handle: 'GPT' }]
  await call('ada', 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Plan', shared: true, team, roles: {}, lead: 'GPT', target: 'all' },
    messages: [{ id: 't1', author: 'You', text: 'Hi', time: 1 }],
    versions: [],
  })
  const invite = await call('ada', 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })
  await call('bea', 'POST', 'join', { token: (await invite.json()).token, name: 'Bea' })
  const saved = async (job) => {
    const draft = await call('bea', 'POST', 'shared/ada/s1/draft', { team, roles: { GPT: job }, lead: 'GPT' })
    assert.equal(draft.status, 200)
    return (await (await call('ada', 'GET', 'shared/ada/s1')).json()).metadata.roles.GPT
  }
  const job = { name: 'Fact checker', task: 'Check dates', step: 'check', chosen: true }
  assert.deepEqual(await saved(job), job)
  assert.deepEqual(await saved({ ...job, step: 'boss', chosen: 'yes' }), { name: 'Fact checker', task: 'Check dates' })
})
