import test from 'node:test'
import assert from 'node:assert/strict'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import { identifier } from '../server/identity.ts'
const backend = 'https://backend.example.test'
async function setup(t) {
  const { publicKey, privateKey } = await generateKeyPair('ES256')
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'ES256' }
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(String(url), backend + '/auth/jwks')
    return Response.json({ keys: [jwk] })
  })
  const sign = (claims = {}, options = {}) =>
    new SignJWT({ role: 'authenticated', email: 'ada@example.test', name: 'Ada', ...claims })
      .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
      .setSubject(options.sub ?? 'user-1')
      .setIssuer(options.iss ?? backend)
      .setAudience(options.aud ?? backend)
      .setIssuedAt()
      .setExpirationTime(options.exp ?? '15m')
      .sign(privateKey)
  return { identify: identifier(backend + '/'), sign }
}
const request = (headers = {}, method = 'GET') => new Request('https://app.test/api/workspace', { method, headers })
test('a valid backend JWT identifies the owner and display name', async (t) => {
  const { identify, sign } = await setup(t)
  const token = await sign()
  assert.deepEqual(await identify(request({ authorization: 'Bearer ' + token })), {
    owner: 'user-1',
    display: 'Ada',
  })
  const unnamed = await sign({ name: '' })
  assert.equal((await identify(request({ authorization: 'Bearer ' + unnamed }))).display, 'ada')
})
test('forged, foreign, expired and anonymous tokens are rejected', async (t) => {
  const { identify, sign } = await setup(t)
  const anonymous = { owner: '', display: '' }
  const other = await generateKeyPair('ES256')
  const forged = await new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setSubject('user-1')
    .setIssuer(backend)
    .setAudience(backend)
    .setExpirationTime('15m')
    .sign(other.privateKey)
  for (const token of [
    forged,
    await sign({}, { aud: 'https://elsewhere.test' }),
    await sign({}, { iss: 'https://elsewhere.test' }),
    await sign({}, { exp: Math.floor(Date.now() / 1000) - 60 }),
    await sign({ role: 'anon' }),
    'not-a-jwt',
  ])
    assert.deepEqual(await identify(request({ authorization: 'Bearer ' + token })), anonymous)
  assert.deepEqual(await identify(request()), anonymous)
  assert.deepEqual(await identifier('')(request()), anonymous)
})
test('the image cookie works for reads only', async (t) => {
  const { identify, sign } = await setup(t)
  const cookie = 'theme=light; tandem_token=' + (await sign())
  assert.equal((await identify(request({ cookie }))).owner, 'user-1')
  assert.equal((await identify(request({ cookie }, 'PUT'))).owner, '')
})

test('an unavailable signing key service does not end a valid session', async (t) => {
  const { identify, sign } = await setup(t)
  const signed = request({ authorization: 'Bearer ' + await sign() })
  globalThis.fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 503 }))
  await assert.rejects(identify(signed), { code: 'ERR_JOSE_GENERIC' })
  assert.equal((await identify(signed)).owner, 'user-1')
})

test('the signing key request uses the branch key without forwarding user credentials', async (t) => {
  const { sign } = await setup(t)
  const token = await sign()
  const check = identifier(backend, 'test-branch-publishable-key')
  const user = await check(request({ authorization: 'Bearer ' + token, cookie: 'tandem_token=' + token }))
  assert.equal(user.owner, 'user-1')
  const [url, options] = globalThis.fetch.mock.calls[0].arguments
  assert.equal(url, backend + '/auth/jwks')
  assert.equal(options.headers.get('apikey'), 'test-branch-publishable-key')
  assert.equal(options.headers.has('authorization'), false)
  assert.equal(options.headers.has('cookie'), false)
  assert.equal(options.redirect, 'manual')
})
