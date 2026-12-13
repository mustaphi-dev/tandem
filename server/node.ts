import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { api } from './api.ts'
import { postgres } from './postgres.ts'
// Amplify routes /api here and serves build/client itself; serveStatic covers `npm start`.
const runtime = {
  db: await postgres(),
  secret: process.env.TANDEM_KEY || '',
  hosted: true,
  owner: '',
  display: '',
}
const app = new Hono()
app.all('/api/*', (c) => api.fetch(c.req.raw, runtime))
app.use('*', serveStatic({ root: './build/client' }))
serve({
  fetch: app.fetch,
  hostname: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 3000),
})
