// Roles decide who answers and in what order, and what each model does (ADR-0054, issue #270).
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPrompt } from '../core/prompt.ts'
import { recipients, runRound } from '../core/runner.ts'
import { parseStep, stepPrompt } from '../src/addressed.ts'
import { corrected } from '../core/turns.ts'
import { route, speakers, stepOf } from '../src/models.ts'
import { freshSession, role, roles } from '../src/workspace.js'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

const own = (name, step, task = '') => ({ name, task, step })
const none = { name: '', task: '' }
// Picked in the wrong order on purpose: critic, maker, planner.
function session(jobs = { Mistral: role('Critic'), DeepSeek: role('Copywriter'), GPT: role('Planner') }) {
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

test('preset roles answer plan, research, make, review, whoever was picked or set first', () => {
  const s = session({
    Mistral: role('Editor'),
    DeepSeek: role('Engineer'),
    Claude: role('Researcher'),
    GPT: role('Project manager'),
  })
  for (const { handle } of s.team) {
    s.lead = handle
    assert.deepEqual(order(s), ['GPT', 'Claude', 'DeepSeek', 'Mistral'])
    assert.deepEqual(order(s, '@all go'), ['GPT', 'Claude', 'DeepSeek', 'Mistral'])
  }
  assert.deepEqual(order(s, 'hello'), ['GPT'], 'small talk still gets one reply')
  for (const name of Object.keys(roles)) assert.ok(stepOf(role(name)), name)
  assert.equal(stepOf(role('Devil’s advocate')), 'review')
})
test('with nobody to make it, the researcher checks facts and only the last model may ask the person', async () => {
  const s = session({ GPT: role('Devil’s advocate'), Mistral: role('Researcher'), Qwen: role('Planner') })
  const { prompts } = await run(s, { Qwen: 'The plan.', Mistral: 'The facts.', GPT: 'It is right.' })
  assert.deepEqual(prompts.map(([name]) => name), ['Qwen', 'Mistral', 'GPT'])
  const [plan, facts, review] = prompts.map(([, prompt]) => prompt.slice(prompt.indexOf('\nWorking together\n')))
  assert.match(plan, /Before you reply\n[^]*your first search is what that name is today/)
  assert.match(facts, /the facts behind the work of Qwen[^]*do not trust how Qwen spelled it out/)
  assert.match(review, /First check that its names, terms and facts are right/)
  for (const prompt of [plan, facts]) assert.match(prompt, /Do not ask the person anything/)
  assert.doesNotMatch(review, /Do not ask the person anything/)
})
test('a model sees which sites another one looked up, and is told they outrank its memory', () => {
  const s = session({ GPT: role('Critic'), Qwen: role('Planner') })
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
test('a custom role answers in its step, and one without a usable step counts as Make', () => {
  const s = session({ A1: own('Vérificateur', 'review'), B1: own('Poet'), C1: own('Scoping', 'plan') })
  assert.deepEqual(order(s), ['C1', 'B1', 'A1'])
  s.roles.A1.step = 'nonsense'
  assert.equal(stepOf(s.roles.A1), 'make')
  // A step the person sets wins over the preset's.
  assert.equal(stepOf({ ...role('Critic'), step: 'plan', chosen: true }), 'plan')
})
test('with some roles, models without one make; with none, the one set to answer first does', () => {
  const some = session({ Mistral: role('Critic'), DeepSeek: none, GPT: none })
  some.lead = 'GPT'
  assert.deepEqual(order(some), ['GPT', 'DeepSeek', 'Mistral'])
  const plain = session({ Mistral: none, DeepSeek: none, GPT: none })
  plain.lead = 'GPT'
  assert.deepEqual(speakers(plain), ['GPT', 'Mistral', 'DeepSeek'])
  assert.deepEqual(order(plain, '@DeepSeek @GPT go'), ['DeepSeek', 'GPT'], 'typed order without roles')
})
test('names in a message are put in the order of their roles', () => {
  const { keys, tags } = route(session(), '@Mistral and @GPT, look at this')
  assert.deepEqual([keys, tags], [
    ['GPT', 'Mistral'],
    ['GPT', 'Mistral'],
  ])
})

test('each model is told who does what, and only the maker is told to finish the work', async () => {
  const { prompts, authors } = await run(session(), { GPT: 'The plan.', DeepSeek: 'The notice.', Mistral: 'Good.' })
  assert.deepEqual(authors, ['GPT', 'DeepSeek', 'Mistral'])
  const [plan, make, review] = prompts.map(([, prompt]) => prompt)
  assert.match(plan, /1\. GPT \(this is you\) · Planner[^]*2\. DeepSeek \(comes after you\) · Copywriter/)
  assert.match(plan, /DeepSeek makes the finished work after you, so do not write any of it/)
  // The rule that keeps a planner from doing the work comes after the request.
  assert.match(plan, /Latest message from the person\nWrite the notice\n\nBefore you reply\n[^]*begin with “For DeepSeek:”/)
  assert.match(make, /1\. GPT \(has replied\)[^]*Your part is to make the finished work/)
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
  assert.match(prompts[1][1], /GPT \(could not reply, so go on without it\)/)
  // With nothing made, the reviewer does the job.
  const failed = await run(session(), { GPT: 'Plan.', DeepSeek: new Error('Busy'), Mistral: 'The notice.' })
  assert.match(failed.prompts[2][1], /Your part is to make the finished work/)
})
test('with nobody to make it, the first model does the whole job', async () => {
  const s = session({ Mistral: role('Critic'), GPT: role('Planner') })
  const { prompts } = await run(s, { GPT: 'The poem.', Mistral: 'Good.' })
  assert.match(prompts[0][1], /Your part is to make the finished work/)
  assert.match(prompts[1][1], /check the work of GPT/)
})

test('a review sends work back once, and the next reviewer reads the correction', async () => {
  const s = session({
    Mistral: role('Critic'),
    Claude: role('Editor'),
    DeepSeek: role('Copywriter'),
    GPT: role('Planner'),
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

test('reading a custom role accepts one of four words and nothing else', () => {
  assert.equal(parseStep('REVIEW'), 'review')
  assert.equal(parseStep('<think>PLAN?</think>\n**Research.**'), 'research')
  for (const text of ['', 'PLAN or MAKE', 'I would say review', '<think>PLAN']) assert.equal(parseStep(text), undefined)
  assert.match(stepPrompt(own('Fact checker', undefined, 'Checks dates')), /<role>\nFact checker\nChecks dates\n<\/role>/)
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
    reads.push(JSON.parse(init.body).prompt)
    return read(reads.length)
  })
  const { Store } = await import('../src/store.ts')
  const { openWorkspace } = await import('../src/storage.ts')
  const store = new Store(await openWorkspace())
  store.choose(['GPT', 'DeepSeek'])
  return { store, reads }
}
test('Shared context shows the model a new session starts with, and a role adds it', async (t) => {
  const { store } = await workspace(t, () => sse('REVIEW'))
  const s = store.session
  store.choose([])
  assert.deepEqual(store.upcoming.team.map((a) => a.handle), ['GPT'])
  assert.ok(store.upcoming.roles.GPT, 'with the role it is saved with')
  assert.deepEqual(s.team, [], 'looking adds nothing')
  store.input('/Critique My idea')
  assert.equal(store.upcoming.team.length, 3, 'the ones this message goes to')
  store.input('')
  store.setRole(s, 'GPT', role('Critic'))
  assert.deepEqual(s.team.map((a) => a.handle), ['GPT'])
  assert.equal(s.roles.GPT.name, 'Critic')
  assert.equal(store.upcoming, s)
})
test('a custom role is read once and keeps its step; a preset or a step the person chose is not read', async (t) => {
  const { store, reads } = await workspace(t, () => sse('REVIEW'))
  const s = store.session
  store.setRole(s, 'GPT', own('Fact checker'))
  await store.placeRole(s, 'GPT')
  assert.equal(s.roles.GPT.step, 'review')
  assert.deepEqual(speakers(s), ['DeepSeek', 'GPT'])
  store.setRole(s, 'DeepSeek', role('Planner'))
  await store.placeRole(s, 'DeepSeek')
  store.setRole(s, 'GPT', { ...s.roles.GPT, step: 'plan', chosen: true })
  await store.placeRole(s, 'GPT')
  assert.equal(reads.length, 1)
  assert.equal(s.roles.GPT.step, 'plan')
})
test('a failed reading leaves the role as Make, and a late one never overwrites a newer role', async (t) => {
  let answer
  const { store } = await workspace(t, (n) =>
    n === 1 ? Response.json({ error: 'Busy' }, { status: 503 }) : new Promise((done) => (answer = done)),
  )
  const s = store.session
  store.setRole(s, 'GPT', own('Fact checker'))
  await store.placeRole(s, 'GPT')
  assert.equal(stepOf(s.roles.GPT), 'make')
  const late = store.placeRole(s, 'GPT')
  while (!answer) await new Promise((r) => setImmediate(r))
  store.setRole(s, 'GPT', own('Poet'))
  answer(sse('REVIEW'))
  await late
  assert.deepEqual(s.roles.GPT, own('Poet'))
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
  const job = { name: 'Fact checker', task: 'Check dates', step: 'review', chosen: true }
  assert.deepEqual(await saved(job), job)
  assert.deepEqual(await saved({ ...job, step: 'boss', chosen: 'yes' }), { name: 'Fact checker', task: 'Check dates' })
})
