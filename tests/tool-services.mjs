// Stands in for Notion, GitHub and Google, following their documented requests and answers.
export const pageId = '1f0c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f'
export const settings = {
  TANDEM_NOTION_ID: 'n-id',
  TANDEM_NOTION_SECRET: 'n-secret',
  TANDEM_GITHUB_ID: 'g-id',
  TANDEM_GITHUB_SECRET: 'g-secret',
  TANDEM_GITHUB_APP: 'tandem-test',
  TANDEM_GOOGLE_ID: 'd-id',
  TANDEM_GOOGLE_SECRET: 'd-secret',
}
export function toolServices() {
  const seen = []
  // Access tokens each service accepts now. Refresh tokens work once.
  const valid = { notion: 'n1', github: 'g1', drive: 'd1' }
  const refresh = { notion: 'nr1', github: 'gr1', drive: 'dr1' }
  let turn = 1
  const reply = (body, status = 200) => Response.json(body, { status })
  const basic = (id, secret) => 'Basic ' + btoa(id + ':' + secret)
  function grant(tool, body) {
    if (body.grant_type === 'refresh_token') {
      if (body.refresh_token !== refresh[tool]) return null
      turn++
      valid[tool] = tool[0] + turn
      // Google's stays the same; the others hand out a new one each time.
      if (tool !== 'drive') refresh[tool] = tool[0] + 'r' + turn
    } else if (body.code !== 'good') return null
    return { access_token: valid[tool], refresh_token: refresh[tool] }
  }
  async function handle(input, init = {}) {
    const url = new URL(String(input))
    const headers = new Headers(init.headers)
    const form = init.body instanceof URLSearchParams
    const body = form ? Object.fromEntries(init.body) : init.body ? JSON.parse(init.body) : undefined
    const path = url.pathname
    const auth = headers.get('authorization')
    seen.push({ method: init.method || 'GET', url: url.href, auth, body, accept: headers.get('accept') })
    if (url.host === 'api.notion.com') {
      if (headers.get('notion-version') !== '2026-12-01') return reply({}, 400)
      if (path === '/v1/oauth/token' || path === '/v1/oauth/revoke') {
        if (auth !== basic('n-id', 'n-secret')) return reply({ error: 'invalid_client' }, 401)
        if (path.endsWith('revoke')) return reply({})
        const token = grant('notion', body)
        return token
          ? reply({ ...token, workspace_name: 'Ada’s notes' })
          : reply({ error: 'invalid_grant' }, 400)
      }
      if (auth !== 'Bearer ' + valid.notion) return reply({}, 401)
      const page = {
        object: 'page',
        id: pageId,
        properties: {
          title: { type: 'title', title: [{ plain_text: 'Trip ' }, { plain_text: 'notes' }] },
        },
      }
      if (path === '/v1/search')
        return reply({ results: 'trip notes'.includes((body.query || '').toLowerCase()) ? [page] : [] })
      if (path === '/v1/pages/' + pageId) return reply(page)
      if (path === '/v1/pages/' + pageId + '/markdown' && init.method === 'PATCH')
        return reply({ object: 'page_markdown' })
      if (path === '/v1/pages/' + pageId + '/markdown')
        return reply({
          markdown:
            '## Plan\n\n![Map](https://files.notion.so/map.png?X-Amz-Signature=private&x=1)\n\nMeet at noon.',
          truncated: false,
        })
      if (path === '/v1/pages' && init.method === 'POST')
        return reply({ id: 'new', url: 'https://www.notion.so/New-1' })
    }
    if (url.host === 'github.com' && path === '/login/oauth/access_token') {
      const token = body.client_secret === 'g-secret' && grant('github', body)
      return reply(token ? { ...token, expires_in: 28800 } : { error: 'bad_verification_code' })
    }
    if (url.host === 'api.github.com') {
      if (path === '/applications/g-id/grant' && auth === basic('g-id', 'g-secret'))
        return new Response(null, { status: 204 })
      if (auth !== 'Bearer ' + valid.github) return reply({}, 401)
      if (path === '/user') return reply({ login: 'ada' })
      if (path === '/user/installations') return reply({ installations: [{ id: 7 }] })
      if (path === '/user/installations/7/repositories')
        return reply({
          repositories: [
            { full_name: 'ada/planner', name: 'planner', owner: { login: 'ada' } },
            { full_name: 'ada/site', name: 'site', owner: { login: 'ada' } },
          ],
        })
      if (path === '/repos/ada/site/git/trees/HEAD')
        return new Response('{"message":"Git Repository is empty."}', { status: 409 })
      if (path === '/repos/ada/planner/git/trees/HEAD')
        return reply({
          tree: [
            { path: 'src', type: 'tree' },
            { path: 'README.md', type: 'blob' },
            { path: 'src/a b.ts', type: 'blob' },
            { path: 'app.exe', type: 'blob' },
          ],
        })
      if (path === '/repos/ada/planner/contents/README.md') return new Response('# Planner\n\nPrivate.')
      if (path === '/repos/ada/planner/contents/src/a%20b.ts') return new Response('export const a = 1')
      return reply({}, 404)
    }
    if (url.host === 'oauth2.googleapis.com') {
      if (path === '/revoke') return reply({})
      const token = body.client_secret === 'd-secret' && grant('drive', body)
      return token
        ? // Google sends the lasting token only once, not with a renewal.
          reply({
            access_token: token.access_token,
            expires_in: 3599,
            ...(body.code && { refresh_token: token.refresh_token }),
          })
        : reply({ error: 'invalid_grant' }, 400)
    }
    if (url.host === 'www.googleapis.com') {
      if (auth !== 'Bearer ' + valid.drive) return reply({}, 401)
      if (path.startsWith('/drive/v3/files/deleted-file')) return reply({}, 404)
      const doc = path.startsWith('/drive/v3/files/document-1')
      if (path.endsWith('/export'))
        return new Response('# Budget\n\n' + url.searchParams.get('mimeType'))
      if (url.searchParams.get('alt') === 'media') return new Response('a,b\n1,2')
      return reply(
        doc
          ? { name: 'Budget', mimeType: 'application/vnd.google-apps.document' }
          : { name: 'costs.csv', mimeType: 'text/csv' },
      )
    }
    throw new Error('Unexpected request to ' + url.host + path)
  }
  return { handle, seen, valid, refresh }
}
