import { createRequire } from 'node:module'
import path from 'node:path'
import { defineConfig } from 'vite'
import { getRequestListener } from '@hono/node-server'
import { localRuntime } from './server/local.ts'
import { api } from './server/api.ts'
const require = createRequire(path.join(process.cwd(), 'package.json'))
const env = (name: string) => JSON.stringify(process.env[name] ?? '')
export default defineConfig(({ isSsrBuild }) => ({
  // The server bundle needs no copy of public/.
  publicDir: isSsrBuild ? false : 'public',
  esbuild: { jsx: 'automatic' },
  build: { outDir: 'build/client', emptyOutDir: true },
  // Amplify sets both for `local run` and every build. The publishable key only grants anon.
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': env('AMPLIFY_BACKEND_URL'),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': env('AMPLIFY_BACKEND_PUBLISHABLE_KEY'),
  },
  plugins: [
    {
      name: 'radix-resolve',
      enforce: 'pre',
      resolveId(source: string) {
        if (!source.startsWith('@radix-ui/') && !source.startsWith('@aws-amplifygen3/')) return null
        try {
          const resolved = require.resolve(source)
          return resolved.includes(`${path.sep}node_modules${path.sep}`) ? resolved : null
        } catch {
          return null
        }
      },
    },
    {
      name: 'tandem-api',
      configureServer(server) {
        // Connect on first use so the client still loads while the local backend starts.
        let local: ReturnType<typeof localRuntime> | undefined
        const listener = getRequestListener(
          async (req) => api.fetch(req, await (await (local ??= localRuntime()))(req)),
          { overrideGlobalObjects: false },
        )
        server.middlewares.use((req, res, next) => {
          if (req.url?.startsWith('/api/')) return void listener(req, res)
          next()
        })
      },
    },
  ],
  server: {
    fs: { deny: ['.env', '.env.*', '**/.git/**', '**/.local/**', '**/server/**', '**/.secrets/**'] },
  },
}))
