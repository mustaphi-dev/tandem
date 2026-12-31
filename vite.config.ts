import { existsSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import { getRequestListener } from '@hono/node-server'
import { localRuntime } from './server/local.ts'
const env = (name: string) => JSON.stringify(process.env[name] ?? '')
const packageFiles = new Map<string, Record<string, unknown> | null>()
function packageFile(name: string) {
  if (packageFiles.has(name)) return packageFiles.get(name) || null
  const file = path.join(process.cwd(), 'node_modules', name, 'package.json')
  let parsed: Record<string, unknown> | null = null
  if (existsSync(file)) {
    try {
      parsed = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      parsed = null
    }
  }
  packageFiles.set(name, parsed)
  return parsed
}
function exportFile(value: unknown, server: boolean): string | undefined {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const record = value as Record<string, unknown>
  for (const key of server ? ['node', 'import', 'default', 'require'] : ['browser', 'import', 'module', 'default']) {
    if (!(key in record)) continue
    const found = exportFile(record[key], server)
    if (found) return found
  }
}
// Amplify's fresh install leaves packages where Vite's resolver cannot see them.
// Point each import at the installed file, following links out of the project cache.
function installed(source: string, server: boolean) {
  const parts = source.split('/')
  const name = source.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
  const sub = parts.slice(source.startsWith('@') ? 2 : 1).join('/')
  if (!name || name === '.' || name === '..') return
  const pkg = packageFile(name)
  if (!pkg) return
  const exports = pkg.exports as Record<string, unknown> | undefined
  const rel =
    (exports && exportFile(exports[sub ? './' + sub : '.'], server)) ||
    (!exports && /\.[a-z]+$/.test(sub) && sub) ||
    (!sub && (pkg.module || pkg.main))
  if (typeof rel !== 'string') return
  const full = path.resolve(process.cwd(), 'node_modules', name, rel)
  if (!existsSync(full)) return
  try {
    return realpathSync(full)
  } catch {
    return full
  }
}
export default defineConfig(({ isSsrBuild }) => ({
  // The server bundle needs no copy of public/.
  publicDir: isSsrBuild ? false : 'public',
  esbuild: { jsx: 'automatic' },
  build: {
    outDir: 'build/client',
    emptyOutDir: true,
    // Rollup reads 1000 files at once, about as many as Amplify's build machine may open. Past that limit a
    // package it can't read is reported as "failed to resolve import".
    rollupOptions: { maxParallelFileOps: 50 },
  },
  // Amplify sets both for `local run` and every build. The publishable key only grants anon.
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': env('AMPLIFY_BACKEND_URL'),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': env('AMPLIFY_BACKEND_PUBLISHABLE_KEY'),
  },
  plugins: [
    {
      name: 'installed-resolve',
      enforce: 'pre',
      resolveId(source: string) {
        // The server bundle must keep Node packages external. Forcing their files
        // inlines pg's circular imports and the process dies before it can listen.
        if (isSsrBuild) return null
        if (!source || source.includes('?') || source.includes('#') || source.startsWith('.') || source.startsWith('/') || source.startsWith('\0'))
          return null
        return installed(source, false) || null
      },
    },
    {
      name: 'tandem-api',
      configureServer(server) {
        const listener = getRequestListener(localRuntime(), { overrideGlobalObjects: false })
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
