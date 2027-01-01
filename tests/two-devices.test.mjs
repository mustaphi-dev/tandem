import test from 'node:test'
import assert from 'node:assert/strict'
import { memoryDatabase } from '../server/memory.ts'
import { createApiHandler } from '../server/runtime.ts'
import { createWriter } from '../src/storage.ts'
import { combine } from '../src/sync.ts'

// ADR-0059: the same account open in two places. Each "device" is a writer with its own copy.
const turn = (id) => ({ id, author: 'You', text: id, time: 1 })
const version = (number, text) => ({ number, text, tag: 'Edit', time: number, at: 0, context: '{}' })
async function setup(t) {
  const db = await memoryDatabase()
  const handler = createApiHandler({
    hosted: false,
    secret: () => Buffer.alloc(32, 1).toString('base64'),
    connect: async () => db,
    identify: async () => ({ owner: 'ada', display: 'Ada' }),
  })
  const net = { lose: false }
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    const headers = { ...init.headers, origin: 'http://localhost:5270' }
    const response = await handler(new Request('http://localhost:5270' + path, { ...init, headers }))
    if (net.lose && init.method === 'PUT') {
      net.lose = false
      throw new TypeError('Failed to fetch')
    }
    // Stored, and then the host gives up on the answer.
    if (net.late && init.method === 'PUT') {
      const status = net.late
      net.late = 0
      return new Response('', { status })
    }
    return response
  })
  const read = async () => (await (await fetch('/api/workspace', { headers: { 'X-Tandem': '1' } })).json()).records
  async function device() {
    const records = await read()
    const here = { shown: 0, error: '', removed: [], sessions: [], settings: undefined }
    for (const { id, metadata, messages, versions } of structuredClone(records))
      if (id === 'settings') here.settings = metadata
      else here.sessions.push({ ...metadata, id, messages, versions })
    here.writer = createWriter(records, (e) => (here.error = e), {
      find: (id) => (id === 'settings' ? here.settings : here.sessions.find((s) => s.id === id)),
      settings: (value) => (here.settings = value),
      added: ({ id, metadata, messages, versions }) =>
        here.sessions.push({ ...metadata, id, messages, versions }),
      removed: (id) => here.removed.push(id),
      changed: () => here.shown++,
    })
    here.save = async (change = {}, id = 's1') => {
      const s = here.sessions.find((item) => item.id === id)
      here.writer.session(Object.assign(s, change))
      await here.writer.flush()
      assert.equal(here.error, '')
      return s
    }
    return here
  }
  const first = await device()
  const context = { brief: '', audience: '', format: 'Summary' }
  first.sessions.push({
    id: 's1', title: 'Trip', mode: 'Co-create', input: '', context, team: [], roles: {}, lead: '',
    target: 'all', updated: 1, messages: [turn('t1')], versions: [version(1, 'One')],
  })
  await first.save()
  const stored = async (id = 's1') => (await read()).find((r) => r.id === id)
  return { net, device, stored }
}

test('typing on a phone while the session is open on a computer is saved without a message', async (t) => {
  const { device, stored } = await setup(t)
  const [mac, phone] = [await device(), await device()]
  await mac.save({ title: 'Trip to Rome' })
  const s = await phone.save({ input: 'Hi, my name is' })
  assert.equal(s.title, 'Trip to Rome')
  assert.equal(phone.shown, 1, 'the page draws what came in')
  assert.equal((await stored()).metadata.input, 'Hi, my name is')
  assert.equal((await stored()).metadata.title, 'Trip to Rome')
  // The computer had no text of its own, so its next save must not clear the phone's.
  await mac.save({ pinned: true })
  assert.equal((await stored()).metadata.input, 'Hi, my name is')
})

test('messages and versions from both are kept', async (t) => {
  const { device, stored } = await setup(t)
  const [mac, phone] = [await device(), await device()]
  const a = mac.sessions[0], b = phone.sessions[0]
  await mac.save({ messages: [...a.messages, turn('mac')], versions: [...a.versions, version(2, 'Mac')] })
  await phone.save({ messages: [...b.messages, turn('phone')], versions: [...b.versions, version(2, 'Phone')] })
  const saved = await stored()
  assert.deepEqual(saved.messages.map((m) => m.id), ['t1', 'mac', 'phone'])
  assert.deepEqual(saved.versions.map((v) => v.text), ['One', 'Mac', 'Phone'])
  assert.deepEqual(b.versions.map((v) => [v.number, v.text]), [[1, 'One'], [2, 'Mac'], [3, 'Phone']])
})

test('a draft changed on both keeps one open and the other as a version', async (t) => {
  const { device, stored } = await setup(t)
  const [mac, phone] = [await device(), await device()]
  await mac.save({ workingDraft: 'Written on the Mac' })
  await phone.save({ workingDraft: 'Written on the phone' })
  const saved = await stored()
  assert.equal(saved.metadata.workingDraft, 'Written on the phone')
  assert.deepEqual(saved.versions.map((v) => v.text), ['One', 'Written on the Mac'])
})

test('a save whose answer was lost is not taken for someone else’s', async (t) => {
  const { net, device, stored } = await setup(t)
  const mac = await device()
  const s = mac.sessions[0]
  net.lose = true
  mac.writer.session(Object.assign(s, { workingDraft: 'First', versions: [...s.versions, version(2, 'Two')] }))
  await mac.writer.flush()
  assert.match(mac.error, /fetch/)
  await mac.save({ workingDraft: 'First, and more' })
  const saved = await stored()
  assert.equal(saved.metadata.workingDraft, 'First, and more')
  assert.deepEqual(saved.versions.map((v) => v.text), ['One', 'Two'])
})

test('a save that was stored but answered with an error is not taken for someone else’s (#329)', async (t) => {
  for (const status of [500, 502, 503, 504]) {
    const { net, device, stored } = await setup(t)
    const mac = await device()
    const phone = await device()
    const s = mac.sessions[0]
    await mac.save({ input: 'He', workingDraft: 'First' })
    net.late = status
    mac.writer.session(Object.assign(s, { input: 'Hello', workingDraft: 'First, and more' }))
    await mac.writer.flush()
    assert.notEqual(mac.error, '', 'the person is told')
    assert.equal((await stored()).metadata.input, 'Hello', 'it was stored')
    // The message is sent, and the draft goes on.
    await mac.save({ input: '', workingDraft: 'First, and more, and done', messages: [...s.messages, turn('t2')] })
    assert.equal(s.input, '')
    const saved = await stored()
    assert.equal(saved.metadata.input, '')
    assert.equal(saved.metadata.workingDraft, 'First, and more, and done')
    assert.deepEqual(saved.versions.map((v) => v.text), ['One'], 'no extra version')
    assert.deepEqual(saved.messages.map((m) => m.id), ['t1', 't2'])

    // A real change from another device, after the same kind of answer, is still taken in.
    await phone.writer.check()
    net.late = status
    mac.writer.session(Object.assign(s, { input: 'Next' }))
    await mac.writer.flush()
    await phone.writer.check()
    await phone.save({ title: 'Trip to Rome', workingDraft: 'From the phone' })
    await mac.save({ input: '', workingDraft: 'From the mac' })
    assert.equal(s.title, 'Trip to Rome')
    assert.equal(s.input, '')
    assert.ok(s.versions.some((v) => v.tag === 'Draft from another device' && v.text === 'From the phone'))
  }
})

test('models chosen on one and a theme on the other are both kept in settings', async (t) => {
  const { device, stored } = await setup(t)
  const first = await device()
  const gpt = { handle: 'GPT', family: 'GPT' }
  const base = { library: { team: [gpt], roles: {}, start: ['GPT'] }, accounts: [], name: 'Ada', pins: [] }
  const save = async (d, change) => {
    d.settings = { ...d.settings, ...change }
    d.writer.settings(d.settings)
    await d.writer.flush()
    assert.equal(d.error, '')
  }
  await save(first, base)
  const [mac, phone] = [await device(), await device()]
  await save(mac, { theme: 'Dark' })
  const team = [gpt, { handle: 'Claude', family: 'Claude' }]
  await save(phone, { library: { ...base.library, team, start: ['Claude'] } })
  const { metadata } = await stored('settings')
  assert.equal(metadata.theme, 'Dark')
  assert.deepEqual(metadata.library.start, ['Claude'])
  assert.equal(phone.settings.theme, 'Dark')
})

test('a tab that comes back takes in changes, new sessions and deletions', async (t) => {
  const { device, stored } = await setup(t)
  const [mac, phone] = [await device(), await device()]
  await phone.save({ input: 'Typed on the phone', messages: [turn('t1'), turn('t2')] })
  phone.sessions.push({ ...structuredClone(phone.sessions[0]), id: 's2', title: 'New', messages: [], versions: [] })
  await phone.save({}, 's2')
  await mac.writer.check()
  assert.equal(mac.sessions[0].input, 'Typed on the phone')
  assert.deepEqual(mac.sessions[0].messages.map((m) => m.id), ['t1', 't2'])
  assert.deepEqual(mac.sessions.map((s) => s.title), ['Trip', 'New'])
  // Reading is not a change, so nothing is waiting to be saved, and the next save is accepted.
  assert.equal(mac.writer.pending(), false)
  await mac.save({ pinned: true })
  phone.writer.remove('s2')
  await phone.writer.flush()
  await mac.writer.check()
  assert.deepEqual(mac.removed, ['s2'])
  // A session deleted elsewhere stays deleted, even when this tab still had something to save.
  await phone.writer.check()
  phone.writer.remove('s1')
  await phone.writer.flush()
  assert.equal(phone.error, '')
  mac.writer.session(Object.assign(mac.sessions[0], { input: 'Late' }))
  await mac.writer.flush()
  assert.equal(mac.error, '')
  assert.deepEqual(mac.removed, ['s2', 's1'])
  assert.equal(await stored(), undefined)
})

test('a session locked elsewhere closes here and does not stop the rest from updating', async (t) => {
  const { device } = await setup(t)
  const [mac, phone] = [await device(), await device()]
  phone.sessions.push({ ...structuredClone(phone.sessions[0]), id: 's0', messages: [], versions: [] })
  await phone.save({}, 's0')
  await mac.writer.check()
  await phone.save({ title: 'Later' }, 's0')
  const post = (path, method, body) =>
    fetch('/api/' + path, {
      method,
      headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
  assert.equal((await post('lock/pin', 'POST', { pin: '1234' })).status, 200)
  assert.equal((await post('lock/sessions/s1', 'PUT')).status, 200)
  phone.sessions.push({ ...structuredClone(phone.sessions[1]), id: 's3', title: 'Third' })
  await phone.save({}, 's3')
  await mac.writer.check()
  assert.deepEqual(mac.removed, ['s1'])
  assert.deepEqual(mac.sessions.map((s) => s.title), ['Trip', 'Later', 'Third'])
  // Its contents never leave the server without the PIN.
  assert.equal((await post('records/s1', 'GET')).status, 423)
  assert.doesNotMatch(await (await post('records', 'GET')).text(), /"s1"/)
})

test('lists keep what each side added and drop what either removed', () => {
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  assert.deepEqual(combine({ x: [a, b] }, { x: [b, c] }, { x: [a, b, d] }), { x: [b, d, c] })
})
