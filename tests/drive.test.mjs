import { test } from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { driveExport } from '../server/drive.ts'
import { readAttachment, maxText } from '../core/attachments.ts'

const key = 'ABCd0123_pQ987'
const sheet = 'https://docs.google.com/spreadsheets/d/' + key + '/edit?usp=sharing#gid=718'
const drive = 'https://drive.google.com/file/d/' + key + '/view?usp=sharing&resourcekey=0-abc'
const doc = 'https://docs.google.com/document/u/1/d/' + key + '/edit'
const post = (url, owner = 'tester', origin = 'http://localhost') =>
  api.request(
    '/api/drive',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tandem': '1', origin },
      body: JSON.stringify({ url }),
    },
    { owner, db: { atomic: async () => [[]] } },
  )
test('Drive imports preserve the sheet tab or file resource key and drop tracking parameters', () => {
  assert.equal(
    driveExport(sheet).download.href,
    'https://docs.google.com/spreadsheets/d/' + key + '/export?format=csv&gid=718',
  )
  assert.equal(
    driveExport(doc).download.href,
    'https://docs.google.com/document/d/' + key + '/export?format=txt',
  )
  assert.equal(
    driveExport(drive).download.href,
    'https://drive.usercontent.google.com/download?id=' + key + '&export=download&resourcekey=0-abc',
  )
})
test('Drive reads require same-origin workspace access and a supported file link', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('Unexpected request'))
  assert.equal((await post(drive, '')).status, 401)
  assert.equal((await post(drive, 'tester', 'https://another.example')).status, 403)
  for (const url of [
    'hello',
    'http://docs.google.com/document/d/' + key,
    drive.replace('.com', '.com.example'),
    drive.replace('file/d', 'drive/folders'),
    drive.replace('drive.google', 'someone@drive.google'),
    drive.replace('.com', '.com:5555'),
  ]) {
    assert.equal((await post(url)).status, 400)
  }
  assert.equal(fetch.mock.callCount(), 0)
})
test('a shared sheet becomes a chart using the normal attachment pipeline', async (t) => {
  const data = 'Name,Cost\nA,5\nB,7'
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.headers, undefined)
    if (url === driveExport(sheet).download.href)
      return Response.redirect('https://doc-0k.googleusercontent.com/export')
    return new Response(data, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': "attachment; filename*=UTF-8''Report%20one.csv",
      },
    })
  })
  const res = await post(sheet)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('Cache-Control'), 'no-store')
  assert.equal(res.headers.get('Content-Type'), 'application/octet-stream')
  const file = new File([await res.blob()], decodeURIComponent(res.headers.get('X-File-Name')), {
    type: res.headers.get('X-File-Type'),
  })
  const { item } = await readAttachment(file)
  assert.equal(item.kind, 'chart')
  assert.equal(item.name, 'Report one.csv')
  assert.equal(item.text, data)
  assert.equal(fetch.mock.callCount(), 2)
})
test('Drive imports return a text document or an image without exposing Google URLs', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.includes('usercontent')
      ? new Response('image data', { headers: { 'Content-Type': 'image/webp' } })
      : new Response('Draft one', { headers: { 'Content-Type': 'text/plain' } }),
  )
  const res = await post(doc)
  assert.equal(await res.text(), 'Draft one')
  assert.equal(res.headers.get('X-File-Type'), 'text/plain')
  assert.equal(decodeURIComponent(res.headers.get('X-File-Name')), 'Google Doc.txt')
  const photo = await post(drive)
  assert.equal(photo.headers.get('X-File-Type'), 'image/webp')
  assert.equal(await photo.text(), 'image data')
})
test('restricted shares, external redirects, HTML, unsupported types and oversize data fail closed', async (t) => {
  const replies = [
    Response.redirect('https://accounts.google.com/signin'),
    Response.redirect('https://another.example'),
    new Response(null, { status: 403 }),
    new Response('<html>Sign in</html>', { headers: { 'Content-Type': 'text/html' } }),
    new Response('abc', { headers: { 'Content-Type': 'application/pdf' } }),
    new Response('x'.repeat(4 * maxText + 1), { headers: { 'Content-Type': 'text/plain' } }),
  ]
  const n = replies.length
  const fetch = t.mock.method(globalThis, 'fetch', async () => replies.shift())
  for (let i = 0; i < n; i++) {
    const res = await post(drive)
    assert.equal(res.status, 400)
    assert.match((await res.json()).error, /accessible|Choose/)
  }
  assert.equal(fetch.mock.callCount(), n)
})
