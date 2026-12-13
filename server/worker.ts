import type { D1Database } from '@cloudflare/workers-types'
import { api } from './api.ts'
import { database } from './database.ts'
declare const ASSET_MAP: Record<string, [string, string]>
type Bindings = { DB: D1Database; TANDEM_KEY: string }
function name(headers: Headers) {
  const full = headers.get('oai-authenticated-user-full-name')
  if (full)
    try {
      return headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf8' ||
        headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8'
        ? decodeURIComponent(full)
        : full
    } catch {}
  return headers.get('oai-authenticated-user-email')?.split('@')[0] || 'My workspace'
}
export default {
  async fetch(req: Request, env: Bindings) {
    const path = new URL(req.url).pathname
    if (path.startsWith('/api/')) {
      const db = database(
        async (sql, params, method) => {
          const stmt = env.DB.prepare(sql).bind(...params)
          if (method === 'run') {
            await stmt.run()
            return { rows: [] }
          }
          return { rows: await stmt.raw() }
        },
        async (queries) =>
          (await env.DB.batch(queries.map((q) => env.DB.prepare(q.sql).bind(...q.params)))).map(
            (r) => r.results as Record<string, unknown>[],
          ),
      )
      return api.fetch(req, {
        db,
        owner: req.headers.get('oai-authenticated-user-id') || '',
        secret: env.TANDEM_KEY,
        display: name(req.headers),
        hosted: true,
      })
    }
    const asset = ASSET_MAP[path === '/' ? '/index.html' : path]
    if (!asset) return new Response('Not found', { status: 404 })
    const [contentType, body] = asset
    return new Response(
      Uint8Array.from(atob(body), (c) => c.charCodeAt(0)),
      {
        headers: {
          'Content-Type': contentType,
          'Cache-Control': path.startsWith('/assets/') ? 'private,max-age=3600' : 'no-cache',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
        },
      },
    )
  },
}
