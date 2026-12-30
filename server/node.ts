import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { usableSecret } from './oauth.ts'
import { createApiHandler } from './runtime.ts'
import { missingSettings } from './tools.ts'

// Amplify routes /api here and serves build/client itself; serveStatic covers `npm start`.
// Says only whether the key can be used, never what it is.
if (!usableSecret(process.env.TANDEM_KEY || ''))
  console.error('TANDEM_KEY is missing or is not 32 bytes in base64. Connecting OpenRouter is off.')
for (const name of missingSettings()) console.error(name + ' is missing or empty.')
const handle = createApiHandler({ hosted: true, secret: () => process.env.TANDEM_KEY || '' })
const app = new Hono()
app.all('/api/*', (c) => handle(c.req.raw))
app.use('*', serveStatic({ root: './build/client' }))
export const server = serve({
  fetch: app.fetch,
  hostname: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 3000),
})
