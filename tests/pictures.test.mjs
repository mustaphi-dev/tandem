import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { markAsAI } from '../core/ai-mark.ts'
import { buildPrompt } from '../core/prompt.ts'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { finish, start } from '../server/oauth.ts'
import { publicPage, publicRoute, publish, servePublic } from '../server/public.ts'
import { keepModel } from '../src/library.js'
import { liveModels } from '../src/models.ts'
import { drawsOnly, makePicture, refreshAccount } from '../src/openrouter.ts'
import { fitShape, named, parsePlans, parseWish, pictureName } from '../src/pictures.ts'
import { openWorkspace } from '../src/storage.ts'
import { Store } from '../src/store.ts'
import { freshSession } from '../src/workspace.js'
import { sentBody } from './sent-body.mjs'

// The smallest file that reads as WebP. The browser's own drawing is replaced below.
const webp =
  'data:image/webp;base64,' + Buffer.from('RIFF\x0c\0\0\0WEBPVP8 \0\0\0\0', 'latin1').toString('base64')
const png = Buffer.from('\x89PNG\r\n\x1a\n picture', 'latin1')
const stored = 'https://storage.googleapis.com/openrouter-generated-media-us/v1/x'
const both = { input_modalities: ['text', 'image'], output_modalities: ['text', 'image'] }
const only = { input_modalities: ['text', 'image'], output_modalities: ['image'] }
const shapes = (...values) => ({
  aspect_ratio: { type: 'enum', values: [...values, 'auto'] },
  input_references: { max: 2 },
})
const sse = (text) =>
  new Response(
    'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n',
  )

/** Tandem's own server with a made-up OpenRouter behind it. */
async function setup(t, job = () => ({ status: 'completed', urls: [stored] })) {
  const db = await memoryDatabase()
  const secret = Buffer.alloc(32, 1).toString('base64')
  const env = { db, owner: 'ada', display: 'Ada', secret }
  const tab = new Map()
  const canvas = { getContext: () => ({ drawImage() {} }), toDataURL: () => webp }
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    document: {
      addEventListener() {},
      hidden: false,
      getElementById: () => null,
      createElement: () => canvas,
    },
    sessionStorage: { getItem: (k) => tab.get(k) ?? null, setItem: (k, v) => tab.set(k, v) },
    FileReader: class {
      async readAsDataURL(blob) {
        this.result =
          'data:' + blob.type + ';base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64')
        this.onload()
      }
    },
    Image: class {
      naturalWidth = 1600
      naturalHeight = 900
      decode = async () => {}
    },
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  const sent = { described: [], drafts: [], jobs: [], images: [], prompts: [], keys: [] }
  const world = { job, wish: 'PICTURE: new\nSHAPE: 16:9', refuse: undefined, inline: undefined, file: png, description: 'A red kite over a green hill.' }
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    url = String(url)
    if (url === '/api/reply' || url === '/api/synthesis') {
      const { prompt, images } = sentBody(init)
      if (prompt.includes('PICTURE: new, change or no')) return sse(world.wish)
      if (prompt.includes('An image model now makes the picture')) {
        sent.described.push(prompt)
        return sse(world.description)
      }
      if (prompt.includes('PICTURES: numbers, new or none')) return sse(world.place)
      if (prompt.includes('or NOTHING, on one line')) return sse(world.rest)
      if (world.asked && prompt.includes('ASKED:')) return sse(world.asked)
      if (/ASKED:|synthesis to be|Reply with the title only/.test(prompt)) return sse('none')
      if (prompt.includes('Before you write\n')) {
        sent.drafts.push(prompt)
        return sse(world.draft)
      }
      sent.prompts.push({ prompt, images })
      return sse('I would paint it red.')
    }
    if (url.startsWith('/api/')) return api.request(url, init, env)
    if (world.hops?.[url]) return new Response(null, { status: 302, headers: { Location: world.hops[url] } })
    if (url.startsWith(stored)) {
      sent.keys.push(init.headers)
      return new Response(world.file, { headers: { 'Content-Type': 'application/octet-stream' } })
    }
    if (url.startsWith('https://eu.openrouter.ai/api/v1/images/jobs/gen-img-1-abc'))
      return Response.json(world.job())
    const path = url.replace('https://openrouter.ai/api/v1/', '')
    if (path === 'auth/keys') return Response.json({ key: 'key' })
    if (path === 'models/user')
      return Response.json({
        data: [
          { id: 'google/banana', name: 'Google: Banana', architecture: both },
          {
            id: 'x/writer',
            name: 'X: Writer',
            architecture: { input_modalities: ['text'], output_modalities: ['text'] },
          },
        ],
      })
    if (path === 'images/models')
      return Response.json({
        data: [
          {
            id: 'google/banana',
            name: 'Google: Banana',
            architecture: both,
            supported_parameters: shapes('1:1', '16:9'),
          },
          {
            id: 'bfl/flux',
            name: 'BFL: Flux',
            architecture: only,
            supported_parameters: shapes('1:1', '4:5', '16:9'),
          },
        ],
      })
    if (path === 'images/jobs') {
      sent.jobs.push(JSON.parse(init.body))
      return world.refuse?.() || Response.json({ id: 'gen-img-1-abc', status: 'pending' }, { status: 202 })
    }
    if (path === 'images') {
      sent.images.push(JSON.parse(init.body))
      return world.inline()
    }
    if (path.startsWith('images/jobs/')) return Response.json(world.job())
    throw Error('Unexpected address: ' + url)
  })
  const state = new URL(await start(db, 'ada', 'own', 'https://example.org')).searchParams.get('state')
  await finish(db, 'ada', secret, 'own', state)
  await refreshAccount('own')
  return { db, env, sent, world }
}
const agent = { accountId: 'own', modelId: 'bfl/flux' }
const go = new AbortController().signal
const make = (extra, signal = go) => makePicture(agent, { prompt: 'A kite', ...extra }, signal, 1)

test('a slow job is asked about until its picture is there', async (t) => {
  let asked = 0
  const { sent } = await setup(t, () =>
    ++asked < 4 ? { status: 'in_progress' } : { status: 'completed', urls: [stored] },
  )
  const picture = await make({ shape: '16:9' })
  assert.equal(picture.type, 'image/png')
  assert.equal(asked, 4)
  assert.deepEqual(sent.jobs, [{ model: 'bfl/flux', prompt: 'A kite', aspect_ratio: '16:9' }])
  assert.deepEqual(sent.keys, [undefined], 'the key never goes to where pictures are stored')
})

test('a job is checked on the server that runs it, and any kind of picture is known by its content', async (t) => {
  const { world } = await setup(t)
  const at = (host) => () =>
    Response.json({
      id: 'gen-img-1-abc',
      polling_url: 'https://' + host + '/api/v1/images/jobs/gen-img-1-abc',
    })
  world.refuse = at('eu.openrouter.ai')
  const svg = '<?xml version="1.0"?>\n<!-- made -->\n<svg xmlns="http://www.w3.org/2000/svg"/>'
  for (const [file, type] of [
    [png, 'image/png'],
    [Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'],
    ['GIF89a', 'image/gif'],
    [svg, 'image/svg+xml'],
  ]) {
    world.file = file
    assert.equal((await make()).type, type)
  }
  t.mock.method(console, 'error', () => {})
  world.file = '<html>Not found</html>'
  await assert.rejects(make(), /couldn’t make this picture/)
  world.refuse = at('openrouter.ai.example.com')
  await assert.rejects(make(), /couldn’t make this picture/, 'the key goes only to OpenRouter')
})

test('a link that passes on to storage is followed, but only to a public site over HTTPS', async (t) => {
  const { sent, world } = await setup(t)
  const link = 'https://openrouter.ai/api/v1/images/content/abc'
  world.job = () => ({ status: 'completed', urls: [link] })
  world.hops = { [link]: '/moved', 'https://openrouter.ai/moved': stored }
  assert.equal((await make()).type, 'image/png')
  assert.deepEqual(sent.keys, [undefined])
  t.mock.method(console, 'error', () => {})
  for (const to of [
    'http://storage.googleapis.com/openrouter-generated-media-us/x',
    'https://169.254.169.254/latest',
    'https://[::1]/x',
    'https://localhost/x',
    'https://example.com:8443/x',
    link,
  ]) {
    world.hops = { [link]: to }
    await assert.rejects(make(), /couldn’t make this picture/, to)
  }
})

test('a picture is fetched only from where OpenRouter keeps them', async (t) => {
  const { world } = await setup(t)
  for (const url of [
    'https://example.com/x.png',
    'http://storage.googleapis.com/openrouter-generated-media-us/x',
    'https://storage.googleapis.com/someone-else/x',
    'https://storage.googleapis.com/openrouter-generated-media-us/../someone-else/x',
    'https://storage.googleapis.com@example.com/openrouter-generated-media-us/x',
    undefined,
  ]) {
    world.job = () => ({ status: 'completed', urls: [url] })
    await assert.rejects(make(), /couldn’t make this picture/, String(url))
  }
})

test('a failure says why, and never repeats what OpenRouter wrote', async (t) => {
  const { world } = await setup(t)
  t.mock.method(console, 'error', () => {})
  world.job = () => ({ status: 'failed', error: 'Flagged by moderation <b>x</b>' })
  await assert.rejects(make(), {
    message: 'The model refused this under its own rules. Ask for it in another way.',
  })
  const answers = [
    [402, 'Insufficient credits', /balance and key limit/],
    [403, '{"error":{"metadata":{"limit_source":"openrouter_key_limit"}}}', /balance and key limit/],
    [403, 'no', /Access denied/],
    [404, 'no', /no longer offers/],
    [429, 'slow down', /Rate limited/],
    [500, 'oops', /couldn’t make this picture/],
  ]
  for (const [status, text, expected] of answers) {
    world.refuse = world.inline = () => new Response(text, { status })
    await assert.rejects(make(), expected, String(status))
  }
  world.refuse = world.inline = () =>
    new Response('No endpoints match your data policy for Secret Kite', { status: 404 })
  await assert.rejects(make(), /privacy settings don’t allow/)
  const log = console.error.mock.calls.map((call) => call.arguments.join(' '))
  assert.equal(log.at(-1), 'Tandem picture failed: at once 404 endpoints policy')
  assert.doesNotMatch(log.join(), /kite|oops|<b>/i)
})

test('an account that cannot use jobs gets its picture in one request', async (t) => {
  const { sent, world } = await setup(t)
  world.refuse = () => Response.json({ error: { message: 'Jobs need stored URLs' } }, { status: 400 })
  world.inline = () =>
    Response.json({ data: [{ b64_json: btoa('RIFF1234WEBPnow') }], usage: { total_tokens: 7 } })
  assert.equal(await (await make({ references: [webp] })).text(), 'RIFF1234WEBPnow')
  assert.deepEqual(sent.images[0].input_references, [{ type: 'image_url', image_url: { url: webp } }])
  world.inline = () => Response.json({ data: [{ b64_json: btoa('<script>'), media_type: 'text/html' }] })
  await assert.rejects(make(), /couldn’t make this picture/)
  world.inline = () => new Response('violates our content policy', { status: 400 })
  await assert.rejects(make(), /refused this under its own rules/)
})

test('Stop ends the wait at once', async (t) => {
  await setup(t, () => ({ status: 'pending' }))
  const stop = new AbortController()
  const waiting = makePicture(agent, { prompt: 'A kite' }, stop.signal, 60_000)
  setTimeout(() => stop.abort(), 30)
  await assert.rejects(waiting, { name: 'AbortError' })
  // Also when it is pressed before the wait begins.
  await assert.rejects(makePicture(agent, { prompt: 'A kite' }, AbortSignal.abort(), 60_000), { name: 'AbortError' })
})

test('models that draw are listed with their shapes, and the rest stay as they were', async (t) => {
  await setup(t)
  const models = liveModels([
    { id: 'a/b', architecture: only },
    { id: 'a/c', architecture: only, drawing: { shapes: [], references: 0 } },
    { id: 'a/d' },
  ])
  assert.deepEqual(
    models.map((m) => [m.modelId, m.writes, !!m.drawing]),
    [
      ['a/c', false, true],
      ['a/d', true, false],
    ],
  )
  assert.equal(drawsOnly(agent), true)
  assert.equal(drawsOnly({ accountId: 'own', modelId: 'google/banana' }), false)
})

test('a message says whether it wants a picture, and in which shape', () => {
  assert.deepEqual(parseWish('**PICTURE:** New\nSHAPE: 9:16'), { picture: 'new', shape: '9:16', count: 1 })
  assert.deepEqual(parseWish('PICTURE： change\nSHAPE： 1：1'), { picture: 'change', shape: '1:1', count: 1 })
  assert.deepEqual(parseWish('PICTURE: no\nSHAPE: none'), { picture: 'no', shape: '', count: 1 })
  assert.deepEqual(parseWish('PICTURE: new\nSHAPE: 0:9'), { picture: 'new', shape: '', count: 1 })
  assert.equal(parseWish('I cannot help'), undefined)
  assert.deepEqual(parseWish('PICTURE: change\nSHAPE: none\nCOUNT: 2\nWHICH: 2 and 3').which, [1, 2])
  assert.equal(parseWish('PICTURE: change\nSHAPE: none\nCOUNT: 3\nWHICH: all').which, undefined)
  for (const [said, count] of [['3', 3], ['several', 0], ['0', 1], ['none', 1], ['**12**', 12]])
    assert.equal(parseWish('PICTURE: new\nSHAPE: none\nCOUNT: ' + said).count, count, said)
  const can = { shapes: ['1:1', '4:5', '16:9'], references: 0 }
  assert.deepEqual(fitShape('1920:1080', can), { shape: '16:9', exact: true })
  assert.deepEqual(fitShape('5:7', can), { shape: '4:5', exact: false })
  assert.deepEqual(fitShape('', can), { shape: '', exact: true })
  assert.deepEqual(fitShape('1:1', { shapes: [], references: 0 }), { shape: '', exact: false })
  assert.equal(pictureName({ prompt: 'A "red"\nkite/hill' }), 'A red kite hill')
})

test('a picture file says that AI made it', () => {
  const marked = Buffer.from(markAsAI(webp, 1600, 900).split(',')[1], 'base64')
  assert.equal(marked.readUInt32LE(4), marked.length - 8)
  assert.equal(marked.subarray(8, 16).toString(), 'WEBPVP8X')
  assert.equal(marked[20] & 4, 4)
  assert.deepEqual([marked.readUIntLE(24, 3) + 1, marked.readUIntLE(27, 3) + 1], [1600, 900])
  assert.match(marked.toString(), /digitalsourcetype\/trainedAlgorithmicMedia/)
})

const say = async (store, text) => {
  store.input(text)
  store.send()
  for (let i = 0; i < 1000 && store.run; i++) await new Promise((r) => setTimeout(r, 5))
  await store.writer.flush()
}
async function studio(t, temporary = false) {
  const all = await setup(t)
  const store = new Store(await openWorkspace())
  store.db.accounts.push({ id: 'own', name: 'OpenRouter' })
  const names = {}
  for (const model of ['Flux', 'Banana']) {
    names[model] = keepModel(store.db.library, store.session, {
      family: model,
      accountId: 'own',
      modelId: model === 'Flux' ? 'bfl/flux' : 'google/banana',
      name: model,
    })
  }
  if (temporary) await store.toggleTemporary()
  return { ...all, store, ...names }
}
const images = async (db) => (await db.atomic([sql`select id,data from tandem.draft_images`]))[0]

test('a model that only draws makes a picture, and the others can see it', async (t) => {
  const { db, store, sent, world, Flux } = await studio(t)
  store.choose([Flux])
  await say(store, 'a kite, 16:9')
  const [asked, ...replies] = store.session.messages
  const drawn = replies.find((m) => m.author === Flux)
  assert.equal(drawn.error, undefined)
  assert.equal(drawn.text, '')
  const [item] = drawn.attachments
  assert.deepEqual({ ...item, id: '' }, { kind: 'image', id: '', name: item.name, ai: true })
  assert.equal(sent.jobs[0].prompt, 'a kite, 16:9', 'a first message is sent as it was written')
  assert.deepEqual(asked.recipients, [Flux])
  const [row] = await images(db)
  assert.equal(row.id, item.id)
  assert.match(atob(row.data.split(',')[1]), /trainedAlgorithmicMedia/)

  // Next to a model that writes: that one leaves the picture to it, and its words go into the description.
  store.choose(['GPT', Flux])
  world.wish = 'PICTURE: new\nSHAPE: none'
  await say(store, 'another one for the beach')
  assert.match(sent.prompts.at(-1).prompt, /About the picture\nFlux makes the picture/)
  assert.equal(sent.jobs.at(-1).prompt, 'A red kite over a green hill.')
  assert.equal(sent.jobs.at(-1).input_references, undefined, 'a new picture does not start from the last one')

  // A change takes the last picture along, and a shape the model lacks is said.
  world.wish = 'PICTURE: change\nSHAPE: 5:7'
  await say(store, '@' + Flux + ' taller, and a red sky')
  const changed = store.session.messages.at(-1)
  assert.equal(sent.jobs[2].input_references.length, 1)
  assert.equal(sent.jobs[2].aspect_ratio, '4:5')
  assert.equal(sent.jobs[2].prompt, 'A red kite over a green hill.')
  assert.match(changed.text, /can’t make 5:7, so this is 4:5/)

  // Small talk is not worth a picture, unless the model was named.
  store.choose(['GPT', Flux])
  world.wish = 'PICTURE: no\nSHAPE: none'
  await say(store, 'thanks')
  assert.equal(sent.jobs.length, 3)
  assert.deepEqual(store.session.messages.findLast((m) => m.author === 'You').recipients, ['GPT'])

  // Deleting the file removes the picture itself.
  assert.equal((await images(db)).length, 3)
  await store.deleteFile([{ session: store.session, item, by: [] }])
  const left = (await images(db)).map((r) => r.id)
  assert.equal(left.length, 2)
  assert.ok(left.includes(changed.attachments[0].id) && !left.includes(item.id))
})

test('attached text and a long request reach the picture, and nothing is refused for its length (#330)', async (t) => {
  const { store, sent, world, Flux } = await studio(t)
  store.choose([Flux])
  const attach = (name, text) =>
    (store.session.attachments = [{ kind: 'file', id: name, name, text }])
  const last = () => store.session.messages.at(-1)

  // A first message with a brief in a file.
  attach('Brief.txt', 'The poster says “Harvest Fair”. ' + 'Warm colours. '.repeat(300))
  await say(store, 'make this poster')
  assert.match(sent.described[0], /make this poster/)
  assert.match(sent.described[0], /\[File: Brief\.txt\]\nThe poster says “Harvest Fair”/)
  assert.equal(sent.jobs[0].prompt, 'A red kite over a green hill.')

  // Later the brief is still known, and a long message is read to its end.
  await say(store, 'Again, and ' + 'softer, '.repeat(900) + 'with a BLUE DOOR at the end')
  assert.match(sent.described[1], /BLUE DOOR at the end/)
  assert.match(sent.described[1], /with a BLUE DOOR/)
  assert.doesNotMatch(sent.described[1].split('<chat>')[1].split('</chat>')[0], /softer, … /, 'it is whole')
  assert.match(sent.described[1], /Harvest Fair/)

  // When no description comes back, the person's own words go, shortened to what the server takes.
  world.description = ''
  store.create()
  store.choose([Flux])
  attach('Long.txt', 'A lighthouse. '.repeat(3000))
  await say(store, 'draw this')
  assert.equal(last().error, undefined)
  assert.match(sent.jobs.at(-1).prompt, /^draw this\n\[File: Long\.txt\]/)
  assert.ok(sent.jobs.at(-1).prompt.length <= 8000)
  store.create()
  store.choose([Flux])
  await say(store, 'A castle. ' + 'With many towers. '.repeat(600))
  assert.equal(last().error, undefined)
  assert.ok(sent.jobs.at(-1).prompt.startsWith('A castle. ') && sent.jobs.at(-1).prompt.length <= 8000)
  assert.equal(sent.jobs.length, 4)
})

test('descriptions are read one by one, and an earlier picture counts only if it exists', () => {
  const plans = parsePlans(
    'Here they are.\n**PICTURE 1**\nSTART: 2\nA blue fox.\nIt is big.\n\nPICTURE 2:\n**START:** none\nA red fox.\nPICTURE 3\nSTART: 9\nA green fox.\nPICTURE 4\nSTART: 1\n',
    2,
  )
  assert.deepEqual(plans, [
    { prompt: 'A blue fox.\nIt is big.', from: 1 },
    { prompt: 'A red fox.' },
    { prompt: 'A green fox.' },
  ])
  assert.deepEqual(parsePlans('A fox.', 0), [])
})

test('a picture has a short name, which the image model never sees', () => {
  const plans = parsePlans('PICTURE 1\nNAME: Blue fox\nSTART: 1\nA fox.\nPICTURE 2\n**START:** none\n**NAME:** “Red fox”\nA fox in red.', 1)
  assert.deepEqual(plans, [
    { prompt: 'A fox.', name: 'Blue fox', from: 0 },
    { prompt: 'A fox in red.', name: '“Red fox”' },
  ])
  assert.equal(pictureName(plans[0]), 'Blue fox')
  // Words for the picture itself stay, and a name that is missing or too long is made up for.
  assert.deepEqual(named('NAME: Badge\nA badge that says\nName: Ada'), { prompt: 'A badge that says\nName: Ada', name: 'Badge' })
  assert.deepEqual(named('A badge that says\nName: Ada'), { prompt: 'A badge that says\nName: Ada' })
  assert.deepEqual(named('NAME:\n**Description:** A fox.'), { prompt: 'A fox.' })
  assert.ok(pictureName({ prompt: 'A round-eyed, fluffy golden-cream puppy sits on a small patch of bright green grass' }).length <= 61)
})

const until = async (ready) => {
  for (let i = 0; i < 4000 && !ready(); i++) await new Promise((r) => setTimeout(r, 5))
}
const described = (...texts) => texts.map((text, i) => 'PICTURE ' + (i + 1) + '\n' + text).join('\n\n')
test('several pictures come in one reply, each made on its own (#331)', async (t) => {
  const { db, env, store, sent, world, Flux } = await studio(t)
  store.choose([Flux])
  const last = () => store.session.messages.at(-1)
  const names = (turn) => turn.attachments.map((a) => a.name)

  // Three variants, in a first message.
  world.wish = 'PICTURE: new\nSHAPE: 1:1\nCOUNT: 3'
  world.description = described('A golden puppy.', 'A poodle puppy.', 'A bear-like puppy.')
  await say(store, 'Create three variants of a fluffy puppy.')
  assert.match(sent.described[0], /It makes 3 separate pictures/)
  assert.deepEqual(sent.jobs.map((j) => j.prompt).sort(), ['A bear-like puppy.', 'A golden puppy.', 'A poodle puppy.'])
  assert.ok(sent.jobs.every((j) => j.aspect_ratio === '1:1' && !j.input_references))
  const first = last()
  assert.deepEqual(names(first), ['A golden puppy.', 'A poodle puppy.', 'A bear-like puppy.'], 'in the order they were described')
  assert.equal(first.text, '')
  assert.equal((await images(db)).length, 3)

  // Two of three: the one that stays as it is was described too, and is not made.
  world.wish = 'PICTURE: change\nSHAPE: none\nCOUNT: 2\nWHICH: 2, 3'
  world.description = ['The first.', 'The second, in snow.', 'The third, in snow.']
    .map((text, i) => 'PICTURE ' + (i + 1) + '\nSTART: ' + (i + 1) + '\n' + text)
    .join('\n')
  await say(store, 'change the last two to winter')
  assert.deepEqual(names(last()), ['The second, in snow.', 'The third, in snow.'])
  sent.jobs.length = 3
  store.session.messages = store.session.messages.slice(0, 2)
  sent.described.length = 1

  // A change to one of them starts from that one.
  world.wish = 'PICTURE: change\nSHAPE: none\nCOUNT: 1\nWHICH: 2'
  world.description = 'NAME: Blue poodle puppy\nThe poodle puppy, now blue.'
  await say(store, 'make the second one blue')
  assert.match(sent.described[1], /file name, which is not written in the picture, is: A poodle puppy\.\n/)
  assert.equal(sent.jobs.length, 4)
  assert.equal(sent.jobs[3].input_references.length, 1)
  assert.equal(sent.jobs[3].prompt, 'The poodle puppy, now blue.')
  assert.deepEqual(names(last()), ['Blue poodle puppy'])

  // “Separate photos, not as one”: the chat says how many, and each starts from the picture with all of them.
  world.wish = 'PICTURE: change\nSHAPE: none\nCOUNT: several'
  world.description = 'PICTURE 1\nSTART: 1\nThe left puppy.\nPICTURE 2\nSTART: 1\nThe right puppy.'
  await say(store, 'I want them in separate photos, not as one')
  assert.match(sent.described.at(-1), /Work out from the chat how many/)
  assert.equal(sent.jobs.length, 6)
  for (const job of sent.jobs.slice(4)) {
    assert.equal(job.input_references.length, 1)
    assert.match(job.prompt, /with no panels\.$/)
  }

  // When one fails, the others stay and the reply says so.
  t.mock.method(console, 'error', () => {})
  world.wish = 'PICTURE: new\nSHAPE: none\nCOUNT: 3'
  world.description = described('A cat.', 'A dog.', 'A bird.')
  world.refuse = () => (sent.jobs.at(-1).prompt === 'A dog.' ? Response.json({ error: { message: 'no' } }, { status: 402 }) : undefined)
  await say(store, 'a cat, a dog and a bird, each in its own picture')
  assert.deepEqual(names(last()), ['A cat.', 'A bird.'])
  assert.match(last().text, /^2 of 3 pictures were made\. The others failed: \S/)
  assert.equal(last().error, undefined)

  // When all fail, it is a failed reply that can be tried again, and that makes all of them.
  world.refuse = () => Response.json({ error: { message: 'no' } }, { status: 402 })
  await say(store, 'again')
  assert.ok(last().error)
  assert.equal(last().attachments, undefined)
  world.refuse = undefined
  store.redo(last())
  await settled(store)
  assert.deepEqual(names(last()), ['A cat.', 'A dog.', 'A bird.'])

  // Deleting one leaves the others, and the public page shows each.
  const [gone, ...kept] = last().attachments
  await store.deleteFile([{ session: store.session, item: gone, by: [] }])
  const ids = (await images(db)).map((r) => r.id)
  assert.ok(!ids.includes(gone.id) && kept.every((item) => ids.includes(item.id)))
})

test('more pictures than one reply holds are said, and missing descriptions are made up for (#331)', async (t) => {
  const { store, sent, world, Flux } = await studio(t)
  store.choose([Flux])
  world.wish = 'PICTURE: new\nSHAPE: none\nCOUNT: 50'
  world.description = described('An apple.', 'A pear.')
  await say(store, 'make 50 icons of fruit, each its own file')
  await until(() => !store.run)
  await store.writer.flush()
  const reply = store.session.messages.at(-1)
  assert.match(sent.described[0], /It makes 20 separate pictures/)
  assert.equal(sent.jobs.length, 20)
  assert.equal(reply.attachments.length, 20)
  assert.match(reply.text, /^One reply holds 20 pictures, so ask again for the rest\./)
  assert.ok(sent.jobs.some((j) => /make 50 icons[^]*Make only number 20 of the 20/.test(j.prompt)))
  assert.equal(Object.values(store.session.images).filter(Boolean).length, 0, 'all are saved')
})

test('Stop ends all pictures of a reply (#331)', async (t) => {
  const { store, sent, world, Flux } = await studio(t)
  store.choose([Flux])
  world.wish = 'PICTURE: new\nSHAPE: none\nCOUNT: 9'
  world.description = ''
  world.job = () => ({ status: 'in_progress' })
  store.input('nine foxes, one each')
  store.send()
  await until(() => sent.jobs.length === 4)
  store.stop()
  await settled(store)
  assert.equal(sent.jobs.length, 4, 'the others were never started')
  assert.deepEqual(store.session.messages.map((m) => m.author), ['You'])
})

const settled = async (store) => {
  for (let i = 0; i < 200; i++) await new Promise((r) => setTimeout(r, 1))
  for (let i = 0; i < 1000 && store.run; i++) await new Promise((r) => setTimeout(r, 5))
  await store.writer.flush()
}
const wants = (world, place, text, rest = 'NOTHING') =>
  Object.assign(world, {
    asked: 'ASKED: none\nMENTIONED: none\nSYNTHESIS: yes',
    place: 'PICTURES: ' + place + '\nTEXT: ' + text,
    rest,
    // What the real check says about “add the image to the synthesis”.
    wish: 'PICTURE: change\nSHAPE: none',
  })

test('a picture goes into the synthesis as it is, also without a model that writes (#307)', async (t) => {
  const { store, sent, world, Flux, Banana } = await studio(t)
  const s = store.session
  store.choose([Flux])
  await say(store, 'a kite')
  const [item] = s.messages.at(-1).attachments
  wants(world, '1', 'no')
  await say(store, 'add the image to the synthesis')
  await settled(store)
  assert.equal(sent.jobs.length, 1, 'no second picture')
  assert.equal(s.messages.at(-1).text, 'I’ll add it to the synthesis.')
  assert.equal(s.versions.length, 1)
  assert.match(s.versions[0].text, new RegExp('^!\\[[^\\]]+\\]\\(images/' + item.id + '\\)$'))
  assert.equal(s.versions[0].at, 0, 'the chat is still to be written up')
  assert.equal(sent.drafts.length, 0)

  // While the person edits, it goes into both, so neither Cancel nor Save changes loses it (#313).
  const version = s.versions.pop()
  s.workingDraft = '# My words'
  await say(store, 'add the image to the synthesis')
  await settled(store)
  assert.ok(s.workingDraft.startsWith('# My words\n\n![') && s.workingDraft.includes(item.id))
  assert.equal(s.versions.length, 1)
  assert.equal(s.versions[0].text, version.text)
  delete s.workingDraft

  // Once is enough.
  await say(store, 'add the image to the synthesis')
  await settled(store)
  assert.equal(s.versions.length, 1)

  // A model that draws and writes does not draw either, and a picture can be made for the synthesis.
  store.choose([Banana])
  await say(store, 'add the image to the synthesis')
  await settled(store)
  assert.equal(sent.jobs.length, 1)
  wants(world, 'new', 'no', 'draw a whale')
  world.wish = 'PICTURE: new\nSHAPE: none'
  await say(store, 'draw a whale and add it to the synthesis')
  await settled(store)
  assert.equal(sent.jobs.length, 2)
  assert.equal(s.versions.length, 2)
  assert.ok(s.versions[1].text.startsWith(s.versions[0].text + '\n\n!['))

  // Text comes from a model that writes, which stands in for this one (#309).
  store.choose([Flux])
  wants(world, 'none', 'yes')
  world.draft = '# Whales'
  await say(store, 'write the synthesis')
  await settled(store)
  assert.equal(sent.jobs.length, 2)
  assert.equal(s.messages.at(-1).author, 'GPT')
  assert.equal(sent.drafts.length, 1)
  assert.deepEqual(s.team.map((a) => a.handle), [Flux])
})

test('a written synthesis holds the pictures it was asked for and no made-up ones (#307)', async (t) => {
  const { store, sent, world, Flux } = await studio(t)
  const s = store.session
  store.choose([Flux])
  await say(store, 'a kite')
  const [item] = s.messages.at(-1).attachments
  store.choose(['GPT'])
  wants(world, '1', 'yes')
  world.draft = '# Kites\n\n![No](images/ffffffffffffffff)\n\nFly them.'
  await say(store, 'write a synthesis with the picture')
  await settled(store)
  assert.equal(sent.drafts.length, 1)
  assert.match(sent.drafts[0], new RegExp('Copy each line exactly[^]*images/' + item.id))
  assert.match(s.versions[0].text, new RegExp('^# Kites[^]*Fly them\\.\\n\\n!\\[[^\\]]+\\]\\(images/' + item.id + '\\)$'))
  assert.doesNotMatch(s.versions[0].text, /ffff/)

  // A synthesis with only a picture has no text to update, so the form is still described.
  const only = { ...s, versions: [{ ...s.versions[0], text: '![A kite](images/' + item.id + ')', at: 0 }] }
  const prompt = buildPrompt(only, only.team[0], 'synthesis')
  assert.match(prompt, /Write it as “/)
  assert.match(prompt, /Keep every image/)

  // A shared session shows the model's picture in its synthesis, and no photo that a person added.
  const photo = { kind: 'image', id: 'abcdefabcdefabcd', name: 'My child' }
  const turns = s.messages.map((m, i) => (i ? m : { ...m, attachments: [photo] }))
  const both = '![A kite](images/' + item.id + ')\n\n![My child](images/' + photo.id + ')'
  assert.equal(publicPage(s, turns, both, { id: 'ada', name: 'Ada' }, new Set([item.id])).synthesis, '![A kite](images/' + item.id + ')')
})

test('a question gets an answer, also when only an image model is chosen (#309)', async (t) => {
  const { store, sent, world, Flux } = await studio(t)
  const s = store.session
  store.choose([Flux])
  world.wish = 'PICTURE: no\nSHAPE: none'
  await say(store, 'How do kites fly?')
  assert.equal(sent.jobs.length, 0)
  assert.equal(s.messages.at(-1).author, 'GPT')
  assert.equal(s.messages.at(-1).text, 'I would paint it red.')
  assert.deepEqual(s.messages[0].recipients, ['GPT'])
  assert.deepEqual(s.team.map((a) => a.handle), [Flux], 'the choice of models stays')

  // Trying again asks the same model, which is not in the session.
  store.redo(s.messages.at(-1))
  await settled(store)
  assert.equal(s.messages.at(-1).author, 'GPT')
  assert.equal(s.messages.at(-1).error, undefined)
  assert.equal(sent.prompts.length, 2)

  // A question about a picture goes to a model that can see it.
  world.wish = 'PICTURE: new\nSHAPE: none'
  await say(store, 'a kite')
  world.wish = 'PICTURE: no\nSHAPE: none'
  await say(store, 'which colour is it?')
  assert.notEqual(s.messages.at(-1).author, Flux)
  assert.equal(sent.prompts.at(-1).images.length, 1)
  assert.equal(sent.jobs.length, 1)
})

test('a photo is read by another model when the chosen one cannot (#309)', async (t) => {
  const { store, sent, world } = await studio(t)
  world.wish = 'PICTURE: no\nSHAPE: none'
  const s = store.session
  store.choose(['GPT'])
  s.images = { '0123456789abcdef': webp }
  s.attachments = [{ kind: 'image', id: '0123456789abcdef', name: 'Shop' }]
  await say(store, 'What is this?')
  assert.equal(sent.prompts.at(-1).images.length, 1)
  assert.notEqual(s.messages.at(-1).author, 'GPT')
  assert.equal(s.messages.at(-1).error, undefined)
  assert.deepEqual(s.team.map((a) => a.handle), ['GPT'])
})

test('a model that also writes draws only when asked', async (t) => {
  const { store, sent, world, Banana } = await studio(t)
  store.choose([Banana])
  world.wish = 'PICTURE: no\nSHAPE: none'
  await say(store, 'What is a kite?')
  assert.equal(sent.jobs.length, 0)
  assert.equal(store.session.messages.at(-1).text, 'I would paint it red.')
  world.wish = 'PICTURE: new\nSHAPE: none'
  await say(store, 'Draw one')
  assert.equal(sent.jobs.length, 1)
  assert.equal('aspect_ratio' in sent.jobs[0], false)
  assert.equal(store.session.messages.at(-1).attachments.length, 1)
})

test('a temporary session keeps its pictures out of the database', async (t) => {
  const { db, store, Flux } = await studio(t, true)
  store.choose([Flux])
  await say(store, 'a kite')
  assert.equal(store.session.messages.at(-1).attachments.length, 1)
  assert.equal((await images(db)).length, 0)
  store.stop()
})

test('a failed picture leaves a reply that can be tried again', async (t) => {
  const { store, world, Flux } = await studio(t)
  store.choose([Flux])
  world.refuse = () => new Response('', { status: 402 })
  await say(store, 'a kite')
  const reply = store.session.messages.at(-1)
  assert.match(reply.error, /balance and key limit/)
  assert.equal(reply.attachments, undefined)
  world.refuse = undefined
  store.redo(reply)
  for (let i = 0; i < 1000 && store.run; i++) await new Promise((r) => setTimeout(r, 5))
  assert.equal(store.session.messages.at(-1).attachments.length, 1)
})

test('people in a shared session see its pictures, and a guest’s picture stays', async () => {
  const db = await memoryDatabase()
  const call = (owner, method, path, body) =>
    api.request(
      '/api/' + path,
      {
        method,
        headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      },
      { db, owner, display: owner, secret: '' },
    )
  const save = (revision, metadata, rest) =>
    call('ada', 'PUT', 'records/s1', { revision, metadata, messages: [], versions: [], ...rest })
  const [hers, his, photo] = ['a', 'b', 'c'].map((c) => c.repeat(16))
  const picture = (id) => ({ kind: 'image', id, name: 'Kite', ai: true })
  const team = [{ family: 'Flux', handle: 'Flux' }]
  const metadata = { title: 'Trip', team, context: {}, images: { [hers]: '', [photo]: '' } }
  const reply = (id, file) => ({ id, author: 'Flux', text: '', time: 1, attachments: [file] })
  const first = await save('', metadata, {
    uploads: { [hers]: webp, [photo]: webp },
    messages: [
      {
        id: 'q',
        author: 'You',
        text: 'a kite',
        time: 1,
        attachments: [{ kind: 'image', id: photo, name: 'Me' }],
      },
      reply('m1', picture(hers)),
    ],
  })
  const { revision } = await first.json()
  const { token } = await (
    await call('ada', 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })
  ).json()
  const at = 'shared/ada/s1/images/'
  assert.equal((await call('bea', 'GET', at + hers)).status, 404, 'not a member yet')
  await call('bea', 'POST', 'join', { token, name: 'Bea' })
  assert.equal((await call('bea', 'GET', at + hers)).headers.get('content-type'), 'image/webp')
  await call('bea', 'POST', at + his, { data: webp })
  assert.equal((await call('bea', 'GET', at + his)).status, 404, 'no message has it')
  // A guest's message that names the owner's photo does not make it public.
  const messages = [reply('m2', picture(his)), reply('m3', picture(photo))]
  assert.equal((await call('bea', 'POST', 'shared/ada/s1/turns', { messages, name: 'Bea' })).status, 200)
  await call('bea', 'POST', at + his, { data: webp })
  assert.equal((await call('mal', 'POST', at + hers, { data: webp })).status, 200)
  assert.equal((await call('mal', 'GET', at + hers)).status, 404)
  // The owner's tab does not know the guest's picture yet, and its save leaves it there.
  assert.equal((await save(revision, metadata)).status, 200)
  assert.equal((await call('bea', 'GET', at + his)).status, 200)

  const page = await publish(db, 'ada', 's1', 'Ada')
  const open = (path) => {
    const [, key, part] = publicRoute.exec('/api/public/' + page.token + path)
    return servePublic(db, new Request('https://example.org/'), key, part)
  }
  const shown = await (await open('')).json()
  assert.deepEqual(shown.pictures.toSorted(), [hers, his])
  assert.deepEqual(
    shown.messages.map((m) => [m.files, m.pictures?.length]),
    [
      [1, undefined],
      [undefined, 1],
      [undefined, 1],
      [1, undefined],
    ],
  )
  assert.equal((await open('/images/' + hers)).status, 200)
  assert.equal((await open('/images/' + photo)).status, 404)
})

test('a picture added after publishing is not on the page, and only an attached one is kept', async () => {
  const db = await memoryDatabase()
  const call = (owner, method, path, body) =>
    api.request(
      '/api/' + path,
      { method, headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) },
      { db, owner, display: owner, secret: '' },
    )
  const [early, late, named, gone] = ['a', 'b', 'c', 'd'].map((c) => c.repeat(16))
  const picture = (id) => ({ kind: 'image', id, name: 'Kite', ai: true })
  const reply = (id, file) => ({ id, author: 'Flux', text: 'See ' + named, time: 1, attachments: file && [file] })
  await call('ada', 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Trip', team: [{ family: 'Flux', handle: 'Flux' }], context: {} },
    messages: [{ id: 'q', author: 'You', text: 'a kite', time: 1 }],
    versions: [],
  })
  const { token } = await (await call('ada', 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })).json()
  await call('bea', 'POST', 'join', { token, name: 'Bea' })
  const messages = [
    reply('m1', picture(early)),
    reply('m2', picture(late)),
    reply('m3'),
    reply('m4', { kind: 'deleted', id: gone, name: 'File deleted' }),
  ]
  await call('bea', 'POST', 'shared/ada/s1/turns', { messages, name: 'Bea' })
  const text = `![A](images/${early}) ![B](images/${late})`
  const versions = [{ number: 1, tag: 'Draft', time: 1, text, cover: late }]
  assert.equal((await call('bea', 'POST', 'shared/ada/s1/draft', { versions })).status, 200)
  const at = 'shared/ada/s1/images/'
  const add = (id) => call('bea', 'POST', at + id, { data: webp })
  await add(early)
  const pages = [await publish(db, 'ada', 's1', 'Ada'), await publish(db, 'ada', 's1', 'Ada', 'document')]
  const opened = await servePublic(db, new Request('https://example.org/'), pages[1].token)
  assert.deepEqual((await opened.json()).document, { ai: false, images: [early] })
  for (const id of [late, named, gone]) await add(id)
  assert.equal((await call('ada', 'GET', at + late)).status, 200, 'it arrived in the session')
  assert.equal((await call('ada', 'GET', at + named)).status, 404, 'only text names it')
  assert.equal((await call('ada', 'GET', at + gone)).status, 404, 'it was deleted')
  for (const page of pages) {
    const open = (id) =>
      servePublic(db, new Request('https://example.org/'), page.token, 'images/' + id).then((r) => r.status)
    assert.deepEqual([await open(early), await open(late)], [200, 404])
  }
  // The owner sees it, and can update the page.
  const again = await publish(db, 'ada', 's1', 'Ada')
  const shown = await servePublic(db, new Request('https://example.org/'), again.token, 'images/' + late)
  assert.equal(shown.status, 200)
})

test('the model beside an image model is told not to draw', () => {
  const s = {
    ...freshSession(),
    team: [
      { family: 'GPT', handle: 'GPT' },
      { family: 'Flux', handle: 'Flux' },
    ],
    messages: [{ id: 'q', author: 'You', text: 'Draw a kite', time: 1, recipients: ['GPT', 'Flux'] }],
  }
  assert.doesNotMatch(buildPrompt(s, s.team[0], 'reply'), /About the picture/)
  assert.match(
    buildPrompt({ ...s, artists: ['Flux'] }, s.team[0], 'reply'),
    /Flux makes the picture in this round/,
  )
})
