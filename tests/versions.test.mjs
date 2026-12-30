import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import test from 'node:test'
import { nextVersion, withoutVersions } from '../core/files.ts'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { invite, join } from '../server/sharing.ts'
import { applyShared, createWriter } from '../src/storage.ts'
import { freshSession, snapshot } from '../src/workspace.js'

const version = (number, text = 'Draft ' + number, tag = 'Manual edit') => ({
  number,
  tag,
  time: number,
  text,
})
async function setup(versions = [version(1), version(2, 'SECRET'), version(3)]) {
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
  const saved = await call('ada', 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Trip' },
    messages: [],
    versions,
  })
  const { revision } = await saved.json()
  const read = async () => (await (await call('ada', 'GET', 'workspace')).json()).records[0]
  const drop = (n, owner = 'ada') => call(owner, 'DELETE', 'sessions/s1/versions/' + n)
  return { db, call, revision, read, drop }
}
const numbers = (s) => s.versions.map((v) => v.number)

test('a deleted version is gone from the database, and an older tab cannot save it back', async () => {
  const { call, revision, read, drop } = await setup()
  assert.equal((await drop(2)).status, 200)
  const left = await read()
  assert.deepEqual(numbers(left), [1, 3])
  assert.deepEqual(left.metadata.dropped, [2])
  assert.doesNotMatch(JSON.stringify(left), /SECRET/)
  const stale = { revision, metadata: { title: 'Trip' }, messages: [], versions: [version(4)] }
  assert.equal((await call('ada', 'PUT', 'records/s1', stale)).status, 409)
  assert.equal((await drop(2)).status, 404)
  for (const bad of ['0', '1.5', 'x']) assert.equal((await drop(bad)).status, 400)
})
test('only the owner deletes versions, and a guest’s open tab drops and cannot restore them', async () => {
  const { db, call, drop, read } = await setup()
  await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada', 'edit'))
  assert.equal((await drop(3, 'bea')).status, 404)
  assert.equal((await drop(3)).status, 200)
  const guest = {
    ...freshSession(),
    guest: { owner: 'ada', name: 'Ada', role: 'edit' },
    versions: [version(1), version(2), version(3)],
  }
  applyShared(guest, await (await call('bea', 'GET', 'shared/ada/s1')).json())
  assert.deepEqual(numbers(guest), [1, 2])
  const { messages, context } = freshSession()
  assert.equal(
    (
      await call('bea', 'POST', 'shared/ada/s1/draft', {
        context,
        messages,
        versions: [version(3, 'back')],
      })
    ).status,
    200,
  )
  assert.deepEqual(numbers(await read()), [1, 2])
})
test('a number is not used twice, and the next save sends only the new version', async (t) => {
  const s = { ...freshSession(), id: 's1', versions: [version(1), version(2), version(3)] }
  const sent = []
  t.mock.method(
    globalThis,
    'fetch',
    async (_, init) => (
      sent.push(sentBody(init)),
      Response.json({ revision: 'r' + sent.length })
    ),
  )
  const writer = createWriter(
    [{ id: 's1', revision: 'r', metadata: {}, messages: [], versions: s.versions }],
    () => {},
  )
  for (const [drop, next] of [
    [1, 4],
    [4, 5],
  ]) {
    Object.assign(s, withoutVersions(s, [drop]))
    assert.equal(nextVersion(s), next)
    snapshot(s, 'New ' + next, 'Manual edit')
    writer.session(s)
    await writer.flush()
    assert.deepEqual(numbers(sent.at(-1)), [next])
  }
  Object.assign(s, withoutVersions(s, numbers(s)))
  assert.deepEqual([s.versions.length, nextVersion(s)], [0, 6])
})
test('the public page of a synthesis goes with its last version, not before', async () => {
  const { call, drop } = await setup([version(1), version(2)])
  const token = async () => (await (await call('ada', 'GET', 'sessions/s1/document')).json()).token
  assert.equal((await call('ada', 'POST', 'sessions/s1/document', { name: 'Ada' })).status, 200)
  await drop(2)
  assert.ok(await token())
  await drop(1)
  assert.equal(await token(), null)
})
