import { modes } from './workspace.js'

// Keep the original plain-text key readable across upgrades. A mode picked on
// the landing page belongs to this session only, never to account defaults.
export function keepIdea(storage: Storage, text: string, mode?: string) {
  storage.setItem('tandem.pending', text)
  if (mode && Object.hasOwn(modes, mode)) storage.setItem('tandem.pendingMode', mode)
  else storage.removeItem('tandem.pendingMode')
}

export function takeIdea(storage: Storage) {
  const text = storage.getItem('tandem.pending')
  const mode = storage.getItem('tandem.pendingMode')
  storage.removeItem('tandem.pending')
  storage.removeItem('tandem.pendingMode')
  if (text === null) return null
  return { text, mode: mode && Object.hasOwn(modes, mode) ? mode : undefined }
}
