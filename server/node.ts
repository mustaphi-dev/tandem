import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { createApiHandler } from './runtime.ts'

// Amplify routes /api here and serves build/client itself; serveStatic covers `npm start`.
const handle = createApiHandler({ hosted: true, secret: () => process.env.TANDEM_KEY || '' })
const app = new Hono()
app.all('/api/*', (c) => handle(c.req.raw))
app.use('*', serveStatic({ root: './build/client' }))
export const server = serve({
  fetch: app.fetch,
  hostname: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 3000),
})
