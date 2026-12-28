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

export const readTools = async (): Promise<Tools> => (await request('tools')).json()
export const connectTool = (tool: ToolId, signal: AbortSignal) =>
  signIn({
    start: 'tools/' + tool + '/start',
    result: 'tool-' + tool,
    page: pages[tool],
    name: toolNames[tool],
    signal,
  })
export const disconnectTool = (tool: ToolId) => request('tools/' + tool, undefined, undefined, 'DELETE')

export async function toolItems(tool: ToolId, query: string, inside?: string, signal?: AbortSignal) {
  const response = await request('tools/' + tool + '/items', { query, inside }, signal)
  return (await response.json()).items as Item[]
}
export const openItem = async (tool: ToolId, id: string, signal?: AbortSignal) =>
  readResponse(await request('tools/' + tool + '/open', { id }, signal))

/** A file our server fetched, read the way an uploaded one is. */
export async function readResponse(response: Response) {
  const name = decodeURIComponent(response.headers.get('X-File-Name') || '')
  const type = response.headers.get('X-File-Type') || ''
  return readFile(new File([await response.blob()], name, { type }))
}

/** Opens Google's picker and reads what was picked. Access ends straight after. */
export async function pickFromDrive(signal: AbortSignal) {
  await connectTool('drive', signal)
  try {
    const items = await toolItems('drive', '', undefined, signal)
    return await Promise.all(items.map(({ id }) => openItem('drive', id, signal)))
  } finally {
    void disconnectTool('drive').catch(() => {})
  }
}

export async function saveToNotion(parent: string, title: string, text: string) {
  // Pictures live in Tandem, so Notion could not open them.
  const markdown = text.replace(/!\[([^\]\n]*)\]\(images\/[a-f0-9]{16}\)/g, '$1').trim()
  const response = await request('tools/notion/save', { parent, title: title.slice(0, 200), markdown })
  return (await response.json()).url as string
}
