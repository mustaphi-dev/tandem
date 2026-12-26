import type { Attachment } from '../core/types.ts'
import { modes } from './workspace.js'

export type Idea = {
  text: string
  mode?: string
  handles?: string[]
  attachments?: Attachment[]
  images?: Record<string, string>
}
const extrasKey = 'tandem.pendingExtras'

// Keep the original plain-text key readable across upgrades. A mode picked on
// the landing page belongs to this session only, never to account defaults.
export function keepIdea(storage: Storage, text: string, mode?: string, extras: Partial<Idea> = {}) {
  const { handles, attachments, images } = extras
  storage.removeItem(extrasKey)
  if (handles || attachments) {
    try {
      storage.setItem(extrasKey, JSON.stringify({ handles, attachments, images }))
    } catch {
      // The browser keeps about 5 MB per tab. Stop here rather than lose files without saying so.
      throw Error(
        'These files are too large to keep while you sign in. Sign in first, then attach them.',
      )
    }
  }
  storage.setItem('tandem.pending', text)
  if (mode && Object.hasOwn(modes, mode)) storage.setItem('tandem.pendingMode', mode)
  else storage.removeItem('tandem.pendingMode')
}

export function takeIdea(storage: Storage): Idea | null {
  const text = storage.getItem('tandem.pending')
  const mode = storage.getItem('tandem.pendingMode')
  const saved = storage.getItem(extrasKey)
  storage.removeItem('tandem.pending')
  storage.removeItem('tandem.pendingMode')
  storage.removeItem(extrasKey)
  if (text === null) return null
  let extras: Partial<Idea> = {}
  try {
    if (saved) extras = JSON.parse(saved)
  } catch {}
  return {
    text,
    mode: mode && Object.hasOwn(modes, mode) ? mode : undefined,
    ...extras,
  }
}
