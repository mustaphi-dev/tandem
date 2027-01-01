import { pairedSession } from './example-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { add, snapshot, consolidate } from '../src/workspace.js'
import { runRound, recipients, synthesize } from '../core/runner.ts'
import { buildPrompt, BUDGET, rate } from '../core/prompt.ts'
import { simulateSpeaker } from './simulation.ts'
import { readStream } from '../src/openrouter.ts'
const signal = new AbortController().signal
function round() {
  const s = pairedSession()
  s.team[0].accountId = 'home'
  s.team.push({ family: 'Gemini', handle: 'Gemini', accountId: 'work' })
  s.roles.Gemini = { name: 'Editor', task: 'Summarize the proposals.' }
  add(s, 'You', 'Design a pilot')
  return s
}
test('a mixed round streams real text before later speakers read it and extracts short takeaways', async () => {
  const s = round(),
    prompts = [],
    updates = []
  const result = await runRound(s, recipients(s, '@all go'), {
    signal,
    live: async function* ({ prompt, agent }) {
      prompts.push(prompt)
      yield agent.handle === 'GPT' ? 'Ask 23 volunteers' : 'Later speaker'
      yield ' to participate.\nTakeaway: Recruit 23.'
    },
    simulate: async function* (view) {
      assert.equal(view.messages.at(-1).text, 'Ask 23 volunteers to participate.')
      yield 'We can recruit at the university.'
    },
    onStep: (v) => updates.push(v),
  })
  assert.deepEqual(
    result.map((m) => m.author),
    ['GPT', 'Claude', 'Gemini'],
  )
  assert.equal(result[0].takeaway, 'Recruit 23.')
  assert.equal(updates[1].text, 'Ask 23 volunteers')
  assert.doesNotMatch(prompts[0], /volunteers/)
  assert.match(prompts[1], /Ask 23 volunteers/)
  assert.match(prompts[1], /recruit at the university/)
  assert.equal(s.context.brief, '')
  assert.equal(s.messages.length, 1)
})
test('a bare message reaches every selected model and the prompt keeps the person’s name out', () => {
  const s = round()
  assert.deepEqual(
    recipients(s, 'Plan the launch').map((a) => a.handle),
    ['GPT', 'Claude', 'Gemini'],
  )
  add(s, 'GPT', 'Three levers: recommendations, pricing, and cross-sell.')
  const prompt = buildPrompt(s, s.team[0], 'reply', 'Ada')
  assert.match(prompt, /Your earlier lines are labeled I/)
  assert.match(prompt, /Name one only to answer, agree or disagree with a specific point it made/)
  assert.match(prompt, /write @ and its name exactly as under Participants/)
  assert.match(prompt, /Participants\nClaude, Gemini/)
  assert.match(prompt, /I —/)
  assert.doesNotMatch(prompt, /The person is Ada/)
  assert.doesNotMatch(prompt, /Ada/)
  assert.doesNotMatch(prompt, /GPT —/)
  assert.doesNotMatch(prompt, /Address the person by the first name/)
  assert.doesNotMatch(prompt, /@You/)
})
test('a reply prompt does not name a model that was never added', () => {
  const s = round()
  s.team = ['Mistral', 'GPT', 'DeepSeek'].map((handle) => ({ handle, family: handle }))
  s.lead = 'Mistral'
  s.roles = {
    Mistral: { name: 'Editor', task: '' },
    GPT: { name: 'Strategist', task: '' },
    DeepSeek: { name: 'Critic', task: '' },
  }
  const prompt = buildPrompt(s, s.team[0], 'reply', 'Mustapha')
  assert.match(prompt, /Participants\nGPT, DeepSeek/)
  assert.match(prompt, /Do not name, quote, or @ anyone else/)
  assert.doesNotMatch(prompt, /Claude/)
  assert.doesNotMatch(prompt, /Mustapha/)
})
test('a bare name stays talk, and @Handle gives that model one turn', async () => {
  const s = round()
  const quoted = s.messages[0]
  s.quoteId = quoted.id
  assert.deepEqual(
    recipients(s, 'ask Claude to look').map((a) => a.handle),
    ['GPT', 'Claude', 'Gemini'],
  )
  const cited = await runRound(s, [s.team[0]], {
    signal,
    live: async function* () {
      yield 'The three levers I highlighted still hold. Claude, what would you cut?\nTakeaway: Leave it open.'
    },
  })
  assert.deepEqual(
    cited.map((m) => m.author),
    ['GPT'],
  )
  const asked = await runRound(s, [s.team[0]], {
    signal,
    live: async function* ({ agent, prompt }) {
      if (agent.handle === 'GPT') yield '@Claude what would you cut?\nTakeaway: Ask Claude.'
      else {
        assert.match(prompt, /@Claude what would you cut/)
        yield 'Drop payments.\nTakeaway: Cut payments.'
      }
    },
  })
  assert.deepEqual(
    asked.map((m) => m.author),
    ['GPT', 'Claude'],
  )
  assert.equal(asked[0].replyTo, quoted.id)
  assert.equal(asked[0].note, 'Replying to You')
  assert.equal(asked[1].replyTo, asked[0].id)
  assert.equal(asked[1].note, 'Replying to GPT')
})
test('an @ mention in a reply calls that model, and @all calls the rest once', async () => {
  const s = round()
  const result = await runRound(s, [s.team[0]], {
    signal,
    live: async function* ({ agent }) {
      yield agent.handle === 'GPT' ? '@all what would you cut?' : 'Done.\nTakeaway: Cut it.'
    },
  })
  assert.deepEqual(
    result.map((m) => m.author),
    ['GPT', 'Claude', 'Gemini'],
  )
})
test('a reply points at the message it answers without quoting the sentence', async () => {
  const s = round()
  const quoted = s.messages[0]
  s.quoteId = quoted.id
  const result = await runRound(s, [s.team[0]], {
    signal,
    live: async function* () {
      yield 'Cut the payments step.\nTakeaway: Cut payments.'
    },
  })
  assert.equal(result[0].replyTo, quoted.id)
  assert.equal(result[0].note, 'Replying to You')
  s.mode = 'Critique'
  delete s.quoteId
  s.messages.push(result[0])
  const review = await runRound(s, [s.team[1]], {
    signal,
    simulate: async function* () {
      yield 'The payments step is the weak part.\nTakeaway: Cut it.'
    },
  })
  assert.equal(review[0].replyTo, result[0].id)
  assert.match(review[0].note, /^Reviewing GPT$/)
  assert.doesNotMatch(review[0].note, /payments/)
})
test('a name in code, a person’s name, or a failed reply does not call another model', async () => {
  const s = round()
  const coded = await runRound(s, [s.team[0]], {
    signal,
    live: async function* () {
      yield 'See `Claude` in\n```\n@Gemini\n```\nAsk Ada and all of the team.\nTakeaway: Leave it.'
    },
  })
  assert.deepEqual(
    coded.map((m) => m.author),
    ['GPT'],
  )
  const failed = await runRound(s, [s.team[0]], {
    signal,
    live: async function* () {
      yield 'Ask Claude'
      throw Error('quota exhausted')
    },
  })
  assert.deepEqual(
    failed.map((m) => m.author),
    ['GPT'],
  )
  assert.equal(failed[0].error, 'quota exhausted')
})
test('a parallel reply can name another model without giving them a turn', async () => {
  const s = round()
  s.mode = 'Parallel'
  // One model asked again, in a round that was sent to several.
  s.messages.at(-1).parallel = true
  const result = await runRound(s, [s.team[0]], {
    signal,
    live: async function* () {
      yield 'Claude should look at this.\nTakeaway: Ask Claude.'
    },
  })
  assert.deepEqual(
    result.map((m) => m.author),
    ['GPT'],
  )
  assert.equal(result[0].note, 'Independent take')
})
test('one broken stream preserves partial output as an error and continues without sending it onward', async () => {
  const s = round()
  const result = await runRound(s, s.team, {
    signal,
    simulate: simulateSpeaker,
    live: async function* ({ agent, prompt }) {
      if (agent.handle === 'GPT') {
        yield 'partial answer'
        throw Error('quota exhausted')
      }
      assert.doesNotMatch(prompt, /partial answer|quota exhausted/)
      assert.match(prompt, /Claude/)
      yield 'Done.'
    },
  })
  assert.equal(result.length, 3)
  assert.equal(result[0].error, 'quota exhausted')
  assert.equal(result[0].text, 'partial answer')
  assert.equal(result[2].text, 'Done.')
  s.messages.push(...result)
  assert.doesNotMatch(consolidate(s), /partial answer/)
})
test('parallel requests start together and share only the pre-round transcript', async () => {
  const s = round()
  s.mode = 'Parallel'
  const { promise, resolve } = Promise.withResolvers()
  const started = []
  const task = runRound(s, s.team, {
    signal,
    simulate: async function* (session) {
      started.push('local')
      assert.equal(session.messages.length, 1)
      yield 'Private suggestion'
    },
    live: async function* ({ agent, prompt }) {
      started.push(agent.handle)
      assert.doesNotMatch(prompt, /Private suggestion/)
      if (agent.handle === 'GPT') {
        await promise
        yield 'First result'
      } else throw Error('failed')
    },
  })
  assert.deepEqual(started, ['GPT', 'local', 'Gemini'])
  resolve()
  const results = await task
  assert.equal(results[1].text, 'Private suggestion')
  assert.equal(results[2].error, 'failed')
})
test('abort cancels remaining turns and never fabricates a failure or a draft', async () => {
  const s = round(),
    controller = new AbortController(),
    events = []
  const result = await runRound(s, s.team, {
    signal: controller.signal,
    live: async function* () {
      yield 'Partial'
      controller.abort()
    },
    onStep: (e) => events.push(e),
  })
  assert.equal(result.filter(Boolean).length, 0)
  assert.ok(events.every((e) => e.index === 0 && !e.done))
})
test('synthesis sees the earlier version, brief and new turns apart from older ones and returns a distinct version', async () => {
  const s = round()
  s.context.brief = 'A two-week test'
  const initial = snapshot(s, '# Current version', 'Manual edit')
  add(s, 'Claude', 'Collect feedback.')
  let streamed = ''
  const v = await synthesize(
    s,
    s.team[0],
    async function* ({ kind, prompt }) {
      assert.equal(kind, 'synthesis')
      assert.match(prompt, /Current version/)
      assert.match(prompt, /two-week/)
      assert.match(prompt, /Collect feedback/)
      assert.match(prompt, /Earlier conversation\n.*Design a pilot[^]*New turns\n.*Collect feedback/)
      yield '# Revised'
      yield '\n\nShort plan'
    },
    signal,
    (t) => {
      streamed = t
    },
  )
  assert.equal(v.number, 2)
  assert.equal(v.at, 2)
  assert.equal(v.text, streamed)
  assert.equal(v.tag, 'Synthesis · GPT')
  assert.deepEqual(s.versions, [initial])
  await assert.rejects(
    synthesize(
      s,
      s.team[0],
      async function* () {
        throw Error('offline')
      },
      signal,
    ),
    /offline/,
  )
  assert.deepEqual(s.versions, [initial])
})
test('prompt budget preserves short critical fields and the most recent messages from oversized histories', () => {
  const s = round()
  s.context.brief = 'Budget for retail' + 'x'.repeat(50000)
  s.quoteId = add(s, 'Claude', 'Specific quote' + 'q'.repeat(40000)).id
  snapshot(s, 'Latest draft' + 'd'.repeat(40000), 'Manual edit')
  for (let i = 0; i < 80; i++) add(s, 'Claude', 'Old text ' + i + ' ' + 'r'.repeat(4000))
  add(s, 'You', 'A newer request' + 't'.repeat(20000))
  add(s, 'Claude', 'Most recent reply')
  for (const kind of ['synthesis', 'reply']) {
    const text = buildPrompt(s, s.team[0], kind)
    assert.ok(text.length <= BUDGET)
    for (const value of [
      'Budget for retail',
      'Specific quote',
      'Latest draft',
      'A newer request',
      'Most recent reply',
    ])
      assert.ok(text.includes(value), value)
    assert.doesNotMatch(text, /Old text 0 /)
  }
  assert.equal(rate({ prompt: '0.000001', completion: '0.000003' }), '$1 in · $3 out / 1M tokens')
})
test('event parsing handles split UTF-8, keepalives, provider errors and incomplete streams', async () => {
  async function parse(text) {
    const bytes = new TextEncoder().encode(text)
    const stream = new ReadableStream({
      start(c) {
        for (const b of bytes) c.enqueue(Uint8Array.of(b))
        c.close()
      },
    })
    return Array.fromAsync(readStream(stream))
  }
  const first = ': keepalive\r\ndata: {"choices":[{"delta":{"content":"👩🏾‍💻"}}]}\n\n'
  assert.deepEqual(await parse(first + 'data: [DONE]\n'), ['👩🏾‍💻'])
  await assert.rejects(parse(first), /closed/)
  await assert.rejects(parse('data: {"error":{"message":"not disclosed"}}\n'), /interrupted/)
})
test('an empty or "none" Takeaway line is dropped and the reply stands in for it (#110)', async () => {
  const endings = [
    '\nTakeaway:',
    '\nTakeaway: none',
    '\n**Takeaway:** None.',
    '\n**Takeaway: none**',
    '\nTakeaway:  \n',
  ]
  for (const ending of endings) {
    const s = round()
    const [turn] = await runRound(s, [s.team[0]], {
      signal,
      live: async function* () {
        yield 'Cut the payments step first.' + ending
      },
    })
    assert.equal(turn.text, 'Cut the payments step first.', JSON.stringify(ending))
    assert.equal(turn.takeaway, 'Cut the payments step first.', JSON.stringify(ending))
  }
  const s = round()
  const [kept] = await runRound(s, [s.team[0]], {
    signal,
    live: async function* () {
      yield 'Cut the payments step first.\nTakeaway:\nNone of the other steps matter yet.'
    },
  })
  assert.equal(kept.takeaway, 'None of the other steps matter yet.')
})

test('Parallel models are told to do the work alone, not to hand it out (#159)', () => {
  const s = pairedSession()
  add(s, 'You', 'Each write a version', { request: 'Each write a version' })
  const together = buildPrompt(s, s.team[0])
  const alone = buildPrompt({ ...s, mode: 'Parallel' }, s.team[0])
  assert.match(alone, /answering it alone/)
  assert.match(alone, /Give your own complete answer/)
  assert.doesNotMatch(together, /answering it alone/)
})

test('a file sent earlier stays whole on later messages, even once summarised (#159)', () => {
  const s = pairedSession()
  const text =
    'START ' + 'line of the file. '.repeat(500) + 'MIDDLE ' + 'more of it. '.repeat(500) + 'END'
  const first = add(s, 'You', 'Read this', {
    attachments: [{ kind: 'file', id: 'a'.repeat(16), name: 'cv.txt', text }],
  })
  for (let i = 0; i < 8; i++) add(s, 'GPT', 'Reply ' + i)
  add(s, 'You', 'Now rewrite it', { request: 'Now rewrite it' })
  assert.ok(buildPrompt(s, s.team[0]).includes(text))
  s.summary = { text: 'They sent cv.txt.', through: s.messages[4].id }
  const later = buildPrompt(s, s.team[0])
  assert.ok(later.includes(text))
  assert.ok(!later.includes('Reply 0'))
  assert.match(later, /state only what those or the person say/)
  first.attachments = undefined
  assert.doesNotMatch(buildPrompt(s, s.team[0]), /state only what those/)
})

test('a CV pasted into the message gets the same rule as an attached one (#219)', () => {
  const s = pairedSession()
  const cv = 'Improve my CV\n\nJO BAIDOO\nWard nurse, 2019 to now\n- Give medicines\n- Cover nights\nBSc, 2018'
  add(s, 'You', cv, { request: cv })
  assert.match(buildPrompt(s, s.team[0]), /every line must come from something the person gave/)
  const plain = pairedSession()
  add(plain, 'You', 'Hello', { request: 'Hello' })
  assert.doesNotMatch(buildPrompt(plain, plain.team[0]), /every line must come from/)
})
