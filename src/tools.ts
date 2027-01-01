import { withoutLayout } from '../core/images.ts'
import type { ToolId } from '../server/tools.ts'
import { readFile } from './documents.ts'
import { request, signIn } from './openrouter.ts'

export type { ToolId }
export type Item = { id: string; name: string; hint?: string }
/** Only tools set up on this site are listed. */
export type Tools = Partial<Record<ToolId, { connected: boolean; name: string; manage?: string }>>
export const toolNames = { notion: 'Notion', github: 'GitHub', drive: 'Google Drive' }
const pages = {
  notion: 'https://api.notion.com',
  github: 'https://github.com',
  drive: 'https://accounts.google.com',
}

// Kept until the page reloads, so a menu shows them at once while a new answer loads.
let known: Tools | undefined
export const knownTools = () => known
export const readTools = async (): Promise<Tools> => (known = await (await request('tools')).json())
/**
 * Asks once when the workspace opens which tools are connected, and for the names in each, so the + menu
 * has them ready. The names stay in this tab.
 */
export async function readyTools() {
  const tools = await readTools().catch(() => ({}) as Tools)
  await Promise.allSettled(
    (Object.keys(tools) as ToolId[])
      .filter((tool) => tools[tool]?.connected)
      .map((tool) => toolItems(tool, '')),
  )
}
export const connectTool = (tool: ToolId, signal: AbortSignal) =>
  signIn({
    start: 'tools/' + tool + '/start',
    result: 'tool-' + tool,
    page: pages[tool],
    name: toolNames[tool],
    signal,
  })
export const disconnectTool = (tool: ToolId) => {
  lists.clear()
  return request('tools/' + tool, undefined, undefined, 'DELETE')
}

// Kept until the page reloads, so a list opened again shows at once while a fresh one loads.
const lists = new Map<string, Item[]>()
const listKey = (tool: ToolId, query: string, inside = '') => [tool, inside, query].join('\n')
export const knownItems = (tool: ToolId, query: string, inside?: string) =>
  lists.get(listKey(tool, query, inside))
async function list(tool: ToolId, query: string, inside?: string, signal?: AbortSignal) {
  const response = await request('tools/' + tool + '/items', { query, inside }, signal)
  const found = (await response.json()) as { items: Item[]; partial?: boolean }
  if (!signal?.aborted) lists.set(listKey(tool, query, inside), found.items)
  return found
}
export const toolItems = async (...args: Parameters<typeof list>) => (await list(...args)).items
/** The files in a repository. `partial` when it has more than the list holds. */
export const repositoryFiles = (id: string, signal?: AbortSignal) => list('github', '', id, signal)
export const openItem = async (tool: ToolId, id: string, signal?: AbortSignal) =>
  readResponse(await request('tools/' + tool + '/open', { id }, signal))

/** A file our server fetched, read the way an uploaded one is. */
export async function readResponse(response: Response) {
  const name = decodeURIComponent(response.headers.get('X-File-Name') || '')
  const type = response.headers.get('X-File-Type') || ''
  return readFile(new File([await response.blob()], name, { type }))
}

/** Opens Google's picker and reads what was picked. */
export async function pickFromDrive(signal: AbortSignal) {
  await connectTool('drive', signal)
  const items = await toolItems('drive', '', 'latest', signal)
  return Promise.all(items.map(({ id }) => openItem('drive', id, signal)))
}

// Pictures live in Tandem, so Notion could not open them.
const forNotion = (text: string) =>
  withoutLayout(text).replace(/!\[([^\]\n]*)\]\(images\/[a-f0-9]{16}\)/g, '$1').trim()
export async function saveToNotion(parent: string, title: string, text: string) {
  const markdown = forNotion(text)
  const response = await request('tools/notion/save', { parent, title: title.slice(0, 200), markdown })
  return (await response.json()).url as string
}
/** Adds to the end of a page. What is already there never changes. */
export async function addToNotion(page: string, text: string) {
  const response = await request('tools/notion/add', { page, markdown: forNotion(text) })
  return (await response.json()).url as string
}
