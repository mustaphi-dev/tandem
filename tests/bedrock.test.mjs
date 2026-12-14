import test from 'node:test'
import assert from 'node:assert/strict'
import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { enabledModels, record, relay, usage } from '../server/bedrock.ts'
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
    ['GPT', 'DeepSeek', 'Mistral', 'Mistral', 'Nova', 'Nova', 'Qwen', 'Qwen', 'Kimi', 'MiniMax'],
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

test('replies stop once the daily allowance is used', async (t) => {
  limit(t, 'TANDEM_DAILY_TOKENS', '1000')
  const env = await setup()
  await record(env.db, env.owner, 1000)
  const response = await post(env, 'reply', {
    accountId: 'tandem',
    model: 'openai/gpt-oss-120b',
    prompt: 'Hi',
  })
  assert.equal(response.status, 429)
  assert.match((await response.json()).error, /allowance/)
  const other = await usage(env.db, 'bob')
  assert.deepEqual([other.used, other.remaining], [0, 1000])
  const summary = await api.request('/api/usage', {}, env)
  const body = await summary.json()
  assert.equal(body.used, 1000)
  assert.equal(body.limit, 1000)
  assert.equal(body.scope, 'included')
  assert.equal(body.days.length, 30)
  assert.equal(body.days.at(-1).tokens, 1000)
  assert.ok(body.days.slice(0, -1).every((day) => day.tokens === 0))
})

test('the shared daily cap applies across all users', async (t) => {
  limit(t, 'TANDEM_GLOBAL_DAILY_TOKENS', '1500')
  const env = await setup()
  await record(env.db, 'bob', 1500)
  assert.equal((await usage(env.db, env.owner)).remaining, 0)
})

test('the included account cannot start an OpenRouter sign-in or call an unknown model', async () => {
  const env = { ...(await setup()), secret: 'x'.repeat(44) }
  assert.equal((await post(env, 'oauth/start', { id: 'tandem' })).status, 503)
  const response = await post(env, 'reply', { accountId: 'tandem', model: 'other/model', prompt: 'Hi' })
  assert.equal(response.status, 400)
})
