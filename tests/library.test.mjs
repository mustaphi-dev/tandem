import { exampleData, pairedSession } from './example-fixture.mjs'
import { recipients } from '../core/runner.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { addMember, memberNames, removeMember, route, candidates } from '../src/models.ts'
import { add, freshSession, role, manualPrompt } from '../src/workspace.js'
import {
  prepareWorkspace,
  availableModels,
  attachNamed,
  selectModels,
  manualSession,
  isReady,
  reconcileSession,
  selectConfigured,
  sessionNames,
} from '../src/library.js'
import { refreshAccount, disconnect } from '../src/openrouter.ts'
import { panelShortcut, panelKeys, panelState } from '../src/shortcuts.js'
import { shortcutGroups } from '../src/panels.js'

// Exercise real account and variant checks against a test-only provider catalogue.
const accountId = 'fixture'
const variants = {
  GPT: 'openai/gpt',
  Claude: 'anthropic/claude',
  Gemini: 'google/gemini',
  Grok: 'x-ai/grok',
}
const profile = (family, handle = family) => ({ family, handle, accountId, modelId: variants[family] })
test.before(async () => {
  const fetch = test.mock.method(globalThis, 'fetch', async () =>
    Response.json({ data: Object.values(variants).map((id) => ({ id })) }),
  )
  try {
    await refreshAccount(accountId)
  } finally {
    fetch.mock.restore()
  }
})

function fixture() {
  const original = pairedSession(),
    fresh = freshSession()
  original.team = original.team.map(({ family }) => profile(family))
  const db = {
    sessions: [original, fresh],
    library: structuredClone({ team: original.team, roles: original.roles }),
  }
  prepareWorkspace(db)
  const library = db.library
  addMember(library, profile('Gemini'), role('Researcher'))
  return { db, library, original, fresh, pool: availableModels(fresh, library) }
}

test('adding to Integrations does not attach or expose another session’s instructions', () => {
  const { db, library, original, fresh } = fixture()
  assert.deepEqual(memberNames(original), ['GPT', 'Claude'])
  assert.deepEqual(memberNames(library), ['GPT', 'Claude', 'Gemini'])
  assert.deepEqual(memberNames(fresh), [])
  original.roles.Claude.task = 'Classified edits'
  prepareWorkspace(db)
  assert.notEqual(db.library.roles.Claude.task, original.roles.Claude.task)
  assert.equal(original.roles.Claude.task, 'Classified edits')
  assert.deepEqual(memberNames(fresh), [])
})

test('selecting multiple profiles, removing the lead and clearing are session-local and survive reload', () => {
  const { db, library, original, fresh, pool } = fixture()
  selectModels(fresh, pool, ['Gemini', 'GPT', 'Gemini'])
  assert.deepEqual(route(fresh, '@all begin').keys, ['Gemini', 'GPT'])
  assert.deepEqual(route(fresh, '@GPT review').keys, ['GPT'])
  const saved = add(fresh, 'Gemini', 'An original idea')
  fresh.roles.Gemini.task = 'Prepare test questions'
  selectModels(fresh, availableModels(fresh, library), ['GPT'])
  assert.equal(fresh.lead, 'GPT')
  assert.equal(fresh.messages[0], saved)
  selectModels(fresh, availableModels(fresh, library), ['GPT', 'Gemini'])
  assert.equal(fresh.roles.Gemini.task, 'Prepare test questions')
  assert.notEqual(library.roles.Gemini.task, fresh.roles.Gemini.task)
  assert.deepEqual(memberNames(original), ['GPT', 'Claude'])
  const restored = JSON.parse(JSON.stringify(db))
  prepareWorkspace(restored)
  assert.deepEqual(memberNames(restored.sessions[1]), ['GPT', 'Gemini'])
  selectModels(fresh, pool, [])
  prepareWorkspace(db)
  assert.deepEqual(route(fresh, '@all help').keys, [])
  assert.equal(fresh.messages[0], saved)
  assert.equal(library.team.length, 3)
})

test('typed names attach independently of the default audience, @all stays local', () => {
  const { fresh, pool, library } = fixture()
  fresh.input = '@Claude @gemini @Claude start'
  assert.equal(attachNamed(fresh, pool), true)
  assert.deepEqual(memberNames(fresh), ['Claude', 'Gemini'])
  fresh.input = '@GPT check this'
  assert.equal(attachNamed(fresh, availableModels(fresh, library)), true)
  assert.deepEqual(
    recipients(fresh, fresh.input).map((r) => r.handle),
    ['GPT'],
  )
  assert.deepEqual(route(fresh, '@all answer').keys, ['Gemini', 'Claude', 'GPT'])
  assert.deepEqual(route(fresh, 'again').keys, ['Gemini', 'Claude', 'GPT'])
  assert.deepEqual(memberNames(library), ['GPT', 'Claude', 'Gemini'])
})

test('typing part of a longer handle, quotes in code and email addresses add nobody', () => {
  const { fresh, pool } = fixture()
  fresh.input = '@Gemini'
  assert.equal(attachNamed(fresh, pool, fresh.input.length), false)
  fresh.input = '@GeminiX @all team@GPT.com `@Claude`'
  assert.equal(attachNamed(fresh, pool), false)
  fresh.input = '@gemini '
  assert.equal(attachNamed(fresh, pool, fresh.input.length), true)
  assert.equal(attachNamed(fresh, pool), false)
  assert.deepEqual(memberNames(fresh), ['Gemini'])
})

test('unchecking a model removes only its draft address and keeps other tags and code', () => {
  const { original, library } = fixture()
  original.input = '@GPT @Claude check `@GPT` with x@GPT.com'
  selectModels(original, availableModels(original, library), ['Claude'])
  assert.equal(original.input, '@Claude check `@GPT` with x@GPT.com')
  assert.deepEqual(route(original, original.input).keys, ['Claude'])
})

test('separate account handles support autocomplete and explicit opt-in', async (t) => {
  const { fresh, library } = fixture()
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.endsWith('/models')
      ? Response.json({ data: [{ id: 'openai/test' }] })
      : Response.json({ key: 'test-only' }),
  )
  for (const id of ['work', 'home']) {
    addMember(
      library,
      { family: 'GPT', handle: 'GPT-' + id, accountId: id, modelId: 'openai/test' },
      role('Engineer'),
    )
    await refreshAccount(id)
    t.after(() => disconnect(id))
  }
  const pool = availableModels(fresh, library)
  assert.deepEqual(
    candidates(pool, 'gpt-').map((x) => x.handle),
    ['GPT-work', 'GPT-home'],
  )
  fresh.input = '@GPT-home brief'
  attachNamed(fresh, pool)
  assert.deepEqual(
    fresh.team.map((x) => x.accountId),
    ['home'],
  )
  assert.deepEqual(route(fresh, '@all review').keys, ['GPT-home'])
  removeMember(library, 'GPT-home')
  assert.equal(isReady(fresh.team[0], library), false)
  reconcileSession(fresh, library)
  assert.deepEqual(fresh.team, [])
  assert.equal(fresh.input, '@GPT-home brief')
})

test('copying a manual prompt never attaches its model', () => {
  const { fresh, library } = fixture()
  assert.match(manualPrompt(manualSession(fresh, library, 'Gemini'), 'Gemini'), /Researcher/)
  assert.deepEqual(fresh.team, [])
})

test('shortcuts toggle the correct panels, including a partially collapsed workspace', () => {
  assert.deepEqual(panelState('left', true, true), { left: false, right: true })
  assert.deepEqual(panelState('right', true, true), { left: true, right: false })
  for (const state of [
    [true, true],
    [false, true],
    [true, false],
  ])
    assert.deepEqual(panelState('both', ...state), { left: false, right: false })
  assert.deepEqual(panelState('both', false, false), { left: true, right: true })
})
test('shortcuts are discoverable and work with Command or Control, including shifted key symbols', () => {
  for (const [modifier, prop] of [
    ['⌘', 'metaKey'],
    ['Ctrl', 'ctrlKey'],
  ]) {
    const keys = shortcutGroups(modifier).flatMap(([, rows]) => rows)
    for (const { label, digit, panel } of panelKeys) {
      const event = { [prop]: true, shiftKey: true, code: 'Digit' + digit }
      assert.equal(panelShortcut(event), panel)
      for (const extras of [
        { shiftKey: false },
        { altKey: true },
        { isComposing: true },
        { defaultPrevented: true },
        { [prop]: false },
      ])
        assert.equal(panelShortcut({ ...event, ...extras }), undefined)
      assert.deepEqual(
        keys.find((k) => k[0] === label),
        [label, modifier, 'Shift', digit],
      )
    }
  }
})

test('an unconfigured example retains its history without auto-enabling models', () => {
  const db = exampleData()
  prepareWorkspace(db)
  const s = db.sessions[0],
    pool = availableModels(s, db.library)
  assert.equal(s.messages.length, 4)
  assert.deepEqual(pool.team, [])
  assert.deepEqual(s.team, [])
  assert.ok(pool.setup.some((x) => x.agent.handle === 'GPT' && x.status === 'configure'))
  assert.deepEqual(route(s, '@all review').keys, [])
  s.input = '@ChatGPT @Claude review'
  assert.equal(attachNamed(s, pool), false)
  assert.throws(() => recipients(s, s.input), /Choose a model/)
})

test('Copilot is not offered for setup: no account can supply it', () => {
  const { fresh, library } = fixture()
  const families = availableModels(fresh, library).setup.map((x) => x.agent.family)
  assert.ok(families.includes('Grok'))
  assert.ok(!families.includes('Copilot'))
})

test('catalogue entries are setup actions only, including partial queries and pasted tags', () => {
  const { fresh, library, pool } = fixture()
  assert.deepEqual(candidates(pool, 'gro'), [])
  assert.deepEqual(candidates(pool, 'perplexity'), [])
  assert.throws(() => selectModels(fresh, pool, ['Claude', 'Grok']), /unavailable/)
  assert.deepEqual(fresh.team, [])
  assert.throws(() => manualSession(fresh, library, 'Grok'), /unavailable/)
  fresh.input = '@Grok @Perplexity @all review'
  assert.equal(attachNamed(fresh, pool), false)
  addMember(library, profile('Grok'), role('Critic'))
  const updated = availableModels(fresh, library)
  assert.deepEqual(
    candidates(updated, 'gro').map((x) => x.handle),
    ['Grok'],
  )
  assert.equal(attachNamed(fresh, updated), true)
  assert.deepEqual(route(fresh, fresh.input).unknown, ['Perplexity'])
  assert.throws(() => recipients(fresh, fresh.input), /Choose a model/)
})

test('removing a profile disables old sessions without rewriting drafts, history or roles', () => {
  const { original, library } = fixture()
  original.input = '@GPT @all keep this'
  const message = add(original, 'GPT', 'A prior reply')
  const task = original.roles.Claude.task
  removeMember(library, 'GPT')
  assert.equal(
    availableModels(original, library).team.some((a) => a.handle === 'GPT'),
    false,
  )
  assert.equal(reconcileSession(original, library), true)
  assert.equal(reconcileSession(original, library), false)
  assert.deepEqual(memberNames(original), ['Claude'])
  assert.equal(original.input, '@GPT @all keep this')
  assert.throws(() => recipients(original, original.input), /Choose a model/)
  assert.deepEqual(route(original, '@all continue').keys, ['Claude'])
  assert.equal(original.messages[0], message)
  assert.equal(original.roles.Claude.task, task)
})

test('signed-out, unavailable and expired live variants cannot be attached or silently substituted', async (t) => {
  const { fresh, library } = fixture()
  removeMember(library, 'GPT')
  const accountId = 'school'
  t.after(() => disconnect(accountId))
  const agent = { handle: 'GPT', accountId, family: 'GPT', modelId: 'openai/test' }
  addMember(library, agent, role('Critic'))
  addMember(library, { ...agent, handle: 'Retired', modelId: 'openai/retired' }, role('Engineer'))
  addMember(library, { family: 'GPT', handle: 'GPT-demo' }, role('Editor'))
  const pool = () => availableModels(fresh, library)
  assert.equal(pool().setup.find((x) => x.agent.handle === 'GPT').status, 'signin')
  assert.deepEqual(
    candidates(pool(), 'gpt').map((x) => x.handle),
    [],
  )
  fresh.input = '@GPT design a map'
  assert.equal(attachNamed(fresh, pool()), false)
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.endsWith('/models')
      ? Response.json({ data: [{ id: 'openai/test' }] })
      : Response.json({ key: 'fake' }),
  )
  await refreshAccount(accountId)
  assert.equal(pool().setup.find((x) => x.agent.handle === 'Retired').status, 'unavailable')
  assert.throws(() => selectModels(fresh, pool(), ['Retired']), /unavailable/)
  assert.equal(attachNamed(fresh, pool()), true)
  assert.equal(isReady({ ...agent, modelId: 'openai/other' }, library), false)
  assert.equal(isReady({ ...agent, accountId: 'elsewhere' }, library), false)
  assert.equal(isReady({ family: 'GPT', handle: 'GPT' }, library), false)
  const before = pool()
  await disconnect(accountId)
  assert.throws(() => selectModels(fresh, before, ['GPT']), /unavailable/)
  prepareWorkspace({ sessions: [fresh], library })
  assert.deepEqual(memberNames(fresh), [])
  assert.equal(attachNamed(fresh, pool()), false)
  assert.deepEqual(route(fresh, '@all continue').keys, [])
  assert.equal(fresh.input, '@GPT design a map')
  assert.equal(pool().setup.find((x) => x.agent.handle === 'GPT').status, 'signin')
})

test('setup from a partial mention completes that token and respects intervening edits', () => {
  const { fresh, library } = fixture()
  fresh.input = 'Ask @Gro for edits'
  const mention = { draft: fresh.input, start: 4, end: 8 }
  addMember(library, profile('Grok', 'Reviewer'), role('Editor'))
  selectConfigured(fresh, library, { handle: 'Reviewer', mention })
  assert.equal(fresh.input, 'Ask @Reviewer for edits')
  assert.deepEqual(route(fresh, fresh.input).keys, ['Reviewer'])
  fresh.input = 'Do not overwrite me'
  selectConfigured(fresh, library, { handle: 'GPT', mention })
  assert.equal(fresh.input, 'Do not overwrite me')
})
test('a new session starts with one model, and with several only when the message asks for them', () => {
  const team = ['GPT', 'DeepSeek', 'Mistral', 'Claude'].map((handle) => ({ handle, family: handle }))
  const pool = { team, roles: {}, setup: [] }
  const names = (input, extra) => sessionNames({ ...freshSession(), input, ...extra }, pool)
  assert.deepEqual(names('Plan a trip'), ['GPT'])
  for (const text of ['@all plan a trip', '/parallel plan a trip', '/critique this'])
    assert.deepEqual(names(text), ['GPT', 'DeepSeek', 'Mistral'], text)
  assert.deepEqual(names('Plan a trip', { mode: 'Handoff' }).length, 3)
  assert.deepEqual(names('@all plan', { team: [team[3]] }), ['Claude'], 'chosen models stay')
  assert.deepEqual(sessionNames(freshSession(), { team: [], roles: {}, setup: [] }), [])
})
