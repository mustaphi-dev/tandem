import { existsSync } from 'node:fs'
import { build } from 'esbuild'
import { readdir, readFile, mkdir, copyFile, rm } from 'node:fs/promises'
import { extname } from 'node:path'
const types = {
  '.html': 'text/html;charset=utf-8',
  '.js': 'text/javascript;charset=utf-8',
  '.css': 'text/css;charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
}
const root = 'build/client',
  assets = {}
for (const file of await readdir(root, { recursive: true })) {
  const mime = types[extname(file)]
  if (mime) assets['/' + file] = [mime, (await readFile(root + '/' + file)).toString('base64')]
}
await rm('dist', { force: true, recursive: true })
await mkdir('dist/server', { recursive: true })
await build({
  entryPoints: ['server/worker.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  outfile: 'dist/server/index.js',
  define: { ASSET_MAP: JSON.stringify(assets) },
})
await mkdir('dist/.openai', { recursive: true })
if (existsSync('.openai/hosting.json')) await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json')
