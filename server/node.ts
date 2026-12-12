import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { api } from './api.ts'
import { localRuntime } from './local.ts'
const local = localRuntime()
const app = new Hono()
app.all('/api/*', (c) => api.fetch(c.req.raw, local))
app.use('*', serveStatic({ root: './build/client' }))
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: Number(process.env.PORT || 3000) })
