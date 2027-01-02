// What this browser may keep between visits, besides the sign-in (ADR-0072). Nothing is kept before the person
// accepts. public/privacy.html changes the same choice without this code, so its list must match `kept`.
const key = 'tandem.cookies'
export const kept = [
  'tandem.split.v1',
  'tandem.sidebar',
  'tandem.panel',
  'tandem.theme',
  'tandem.motion',
  'tandem.spoken',
]
const waiting = new Map<string, string>()
const listeners = new Set<() => void>()
/** 'yes', 'no', or empty while the person has not chosen. */
export function choice() {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    // Storage is off, so there is nothing to ask about.
    return 'no'
  }
}
/** Keeps a preference for the next visit, if the person accepted that. */
export function remember(name: string, value: string) {
  const now = choice()
  if (now === 'no') return
  if (!now) return void waiting.set(name, value)
  try {
    localStorage.setItem(name, value)
  } catch {}
}
export function choose(accept: boolean) {
  try {
    localStorage.setItem(key, accept ? 'yes' : 'no')
    if (!accept) for (const name of kept) localStorage.removeItem(name)
  } catch {}
  if (accept) for (const [name, value] of waiting) remember(name, value)
  else void globalThis.caches?.delete('tandem-voice').catch(() => {})
  waiting.clear()
  for (const tell of listeners) tell()
}
export function onChoice(tell: () => void) {
  listeners.add(tell)
  // Chosen in another tab, or on the privacy page.
  const other = (e: StorageEvent) => e.key === key && tell()
  addEventListener('storage', other)
  return () => {
    listeners.delete(tell)
    removeEventListener('storage', other)
  }
}
