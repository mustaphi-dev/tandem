import { defineConfig } from 'vite'
import { getRequestListener } from '@hono/node-server'
import { localRuntime } from './server/local.ts'
import { api } from './server/api.ts'
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  build: { outDir: 'build/client', emptyOutDir: true },
  plugins: [
    {
      name: 'tandem-api',
      configureServer(server) {
        const listener = getRequestListener((req) => api.fetch(req, local), {
          overrideGlobalObjects: false,
        })
        const local = localRuntime()
        server.middlewares.use((req, res, next) => {
          if (req.url?.startsWith('/api/')) return void listener(req, res)
          next()
        })
      },
    },
  ],
  server: {
    fs: { deny: ['.env', '.env.*', '**/.git/**', '**/.local/**', '**/server/**', '**/*.sqlite*'] },
  },
})
