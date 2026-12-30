import test from 'node:test'
import assert from 'node:assert/strict'
import { tokensSpent } from '../core/types.ts'
import { sql } from 'drizzle-orm'
import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { enabledModels, record, relay, reserve, settle, usage } from '../server/bedrock.ts'
import { liveModels } from '../src/models.ts'
import { readStream } from '../src/openrouter.ts'

const post = (env, path, body) =>
  api.request(
    '/api/' + path,
    {
      method: 'POST',
      headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    env,
  )
async function setup() {
  const db = await memoryDatabase()
  return { db, owner: 'alice', secret: '', display: 'Alice' }
}
const tokens = (input, output) => ({
  inputTokens: { total: input, noCache: input, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: output, text: output, reasoning: 0 },
})
const mock = (chunks, finishReason = 'stop') =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start', id: 't' },
          ...chunks.map((delta) => ({ type: 'text-delta', id: 't', delta })),
          { type: 'text-end', id: 't' },
          {
            type: 'finish',
            finishReason: { unified: finishReason, raw: finishReason },
            usage: tokens(40, 12),
          },
        ],
      }),
    }),
  })
function limit(t, name, value) {
  process.env[name] = value
  t.after(() => delete process.env[name])
}
async function collect(stream) {
  let text = ''
  for await (const part of readStream(stream)) text += part
  return text
}

test('every user gets the included models without connecting an account', async () => {
  const env = await setup()
  const response = await post(env, 'models', { accountId: 'tandem' })
  assert.equal(response.status, 200)
  const models = liveModels((await response.json()).data)
  assert.deepEqual(
    models.map((m) => m.family),
    [
      ...['GPT', 'DeepSeek', 'Mistral', 'Mistral', 'Nova', 'Nova', 'Qwen', 'Qwen', 'Kimi', 'MiniMax'],
      ...['GLM', 'Qwen', 'Ergo', 'Nemotron', 'Gemma', 'Claude'],
    ],
  )
  assert.ok(models.find((m) => m.modelId === 'amazon/nova-pro').vision)
  assert.ok(!models.find((m) => m.modelId === 'openai/gpt-oss-120b').vision)
})

test('the included model list follows TANDEM_MODELS', () => {
  assert.deepEqual(
    enabledModels('anthropic/claude-sonnet-5.5, unknown/model').map((m) => m.bedrock),
    ['us.anthropic.claude-sonnet-5-5'],
  )
})

test('a limit of 0 turns the included models off', async (t) => {
  const env = await setup()
  const input = { accountId: 'tandem', model: 'openai/gpt-oss-120b', prompt: 'Hi' }
  for (const name of ['TANDEM_GLOBAL_DAILY_TOKENS', 'TANDEM_USER_TOKENS']) {
    process.env[name] = '0'
    t.after(() => delete process.env[name])
    assert.equal((await post(env, 'reply', input)).status, 429)
    delete process.env[name]
  }
})

test('a limit that is missing or not a number uses the default, and a wrong one is logged', async (t) => {
  const env = await setup()
  const current = async () => (await usage(env.db, env.owner)).limit
  const log = t.mock.method(console, 'error', () => {})
  const usual = await current()
  limit(t, 'TANDEM_USER_TOKENS', ' ')
  assert.equal(await current(), usual)
  assert.equal(log.mock.callCount(), 0)
  for (const wrong of ['6 million', '-1', 'Infinity']) {
    process.env.TANDEM_USER_TOKENS = wrong
    assert.equal(await current(), usual)
    assert.match(log.mock.calls.at(-1).arguments[0], /TANDEM_USER_TOKENS/)
  }
  process.env.TANDEM_USER_TOKENS = '2500'
  assert.equal(await current(), 2500)
})

test('replies stream in the shared event format and count toward the allowance', async () => {
  const env = await setup()
  const model = mock(['Ship ', 'the checklist.'])
  const stream = relay(model, 'Plan a launch', undefined, 100, new AbortController().signal, (n) =>
    record(env.db, env.owner, n),
  )
  assert.equal(await collect(stream), 'Ship the checklist.')
  assert.equal((await usage(env.db, env.owner)).used, 52)
  assert.equal(model.doStreamCalls[0].maxOutputTokens, 100)
})

test('photos are sent as image file parts', async () => {
  const model = mock(['A chart.'])
  const photo = 'data:image/png;base64,iVBORw0KGgo='
  await collect(
    relay(model, 'Describe this', [photo], 100, new AbortController().signal, async () => {}),
  )
  const [message] = model.doStreamCalls[0].prompt
  assert.deepEqual(
    message.content.map((part) => part.type),
    ['text', 'file'],
  )
})

test('a truncated reply is reported as reaching the output limit', async () => {
  const stream = relay(
    mock(['Half'], 'length'),
    'Go',
    undefined,
    5,
    new AbortController().signal,
    async () => {},
  )
  await assert.rejects(collect(stream), /output limit/)
})

test('replies stop once the included tokens are used', async (t) => {
  limit(t, 'TANDEM_USER_TOKENS', '1000')
  const env = await setup()
  await record(env.db, env.owner, 400)
  // Used on an earlier day: it still counts, because the tokens are given once.
  await env.db.atomic([
    sql`insert into tandem.usage(owner,day,tokens) values (${env.owner},current_date - 3,600)`,
  ])
  const response = await post(env, 'reply', {
    accountId: 'tandem',
    model: 'openai/gpt-oss-120b',
    prompt: 'Hi',
  })
  assert.equal(response.status, 429)
  assert.equal((await response.json()).error, tokensSpent)
  const other = await usage(env.db, 'bob')
  assert.deepEqual([other.used, other.remaining], [0, 1000])
  const summary = await api.request('/api/usage', {}, env)
  const body = await summary.json()
  assert.equal(body.used, 1000)
  assert.equal(body.limit, 1000)
  assert.equal(body.scope, 'included')
  assert.equal(body.days.length, 30)
  assert.equal(body.days.at(-1).tokens, 400)
  assert.equal(body.days.at(-4).tokens, 600)
})

test('the shared daily cap applies across all users', async (t) => {
  limit(t, 'TANDEM_GLOBAL_DAILY_TOKENS', '1500')
  const env = await setup()
  await record(env.db, 'bob', 1500)
  assert.equal((await usage(env.db, env.owner)).remaining, 0)
  // Someone with tokens left is told to come back tomorrow, not that theirs are gone.
  const input = { accountId: 'tandem', model: 'openai/gpt-oss-120b', prompt: 'Hi' }
  const response = await post(env, 'reply', input)
  assert.equal(response.status, 429)
  assert.match((await response.json()).error, /today’s limit/)
})

test('the included account cannot start an OpenRouter sign-in or call an unknown model', async () => {
  const env = { ...(await setup()), secret: 'x'.repeat(44) }
  assert.equal((await post(env, 'oauth/start', { id: 'tandem' })).status, 503)
  const response = await post(env, 'reply', { accountId: 'tandem', model: 'other/model', prompt: 'Hi' })
  assert.equal(response.status, 400)
})

test('a reply that is stopped still counts what was sent and written', async () => {
  const env = await setup()
  const stop = new AbortController()
  const model = new MockLanguageModelV4({
    doStream: async ({ abortSignal }) => ({
      stream: simulateReadableStream({
        chunkDelayInMs: 5,
        abortSignal,
        chunks: [
          { type: 'text-start', id: 't' },
          ...Array.from({ length: 200 }, () => ({ type: 'text-delta', id: 't', delta: 'word' })),
        ],
      }),
    }),
  })
  const counts = []
  const held = await reserve(env.db, env.owner, 5000)
  const stream = relay(model, 'p'.repeat(4000), undefined, 100, stop.signal, async (n) => {
    counts.push(n)
    await settle(env.db, env.owner, held, n)
  })
  const reader = stream.getReader()
  await reader.read()
  stop.abort()
  while (!(await reader.read().catch(() => ({ done: true }))).done);
  for (let i = 0; i < 100 && !counts.length; i++) await new Promise((r) => setTimeout(r, 10))
  assert.equal(counts.length, 1)
  assert.ok(counts[0] > 1000 && counts[0] < 1300, String(counts[0]))
  assert.equal((await usage(env.db, env.owner)).used, Math.ceil(counts[0]))
})

test('a reader that goes away does not count a reply twice', async () => {
  const counts = []
  const stream = relay(mock(['Done.']), 'Go', undefined, 100, new AbortController().signal, async (n) => {
    counts.push(n)
    await stream.cancel()
  })
  await new Promise((r) => setTimeout(r, 100))
  assert.deepEqual(counts, [52])
})

test('replies asked for at the same time share one balance', async (t) => {
  limit(t, 'TANDEM_USER_TOKENS', '1000')
  const env = await setup()
  const held = await Promise.all(Array.from({ length: 8 }, () => reserve(env.db, env.owner, 900)))
  // The balance may be passed by one reply, never by all of them.
  assert.equal(held.filter(Boolean).length, 2)
  assert.equal(await reserve(env.db, env.owner, 1), null)
  for (const one of held.filter(Boolean)) await settle(env.db, env.owner, one, 100)
  assert.equal((await usage(env.db, env.owner)).used, 200)
})

test('tokens set aside by one person count toward the daily limit for everyone', async (t) => {
  limit(t, 'TANDEM_GLOBAL_DAILY_TOKENS', '1000')
  const env = await setup()
  assert.ok(await reserve(env.db, 'bob', 1000))
  assert.equal(await reserve(env.db, env.owner, 1), null)
})

test('a reply that ends after the account is deleted leaves no usage behind', async () => {
  const env = await setup()
  const held = await reserve(env.db, env.owner, 500)
  await env.db.atomic([sql`delete from tandem.usage where owner=${env.owner}`])
  await settle(env.db, env.owner, held, 700)
  assert.equal((await usage(env.db, env.owner)).used, 0)
})
