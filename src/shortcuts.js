export const panelKeys = [
  { digit: '1', panel: 'left', label: 'Toggle sidebar' },
  { digit: '2', panel: 'right', label: 'Toggle synthesis' },
  { digit: '0', panel: 'both', label: 'Toggle both panels' },
]
export function searchShortcut(event) {
  return (
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.altKey &&
    !event.shiftKey &&
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === 'k'
  )
}
// A browser tab keeps Command/Control + N for a new window and never sends it to the page. Tandem
// installed as an app does get it, so both this and Command/Control + Shift + O open a session.
// Control + N moves down a line in a Mac text box, so a Mac needs Command.
export function newSessionShortcut(event, mac = /Mac/.test(globalThis.navigator?.platform || '')) {
  if (event.defaultPrevented || event.isComposing || event.altKey) return false
  const key = event.key.toLowerCase()
  if (key === 'n') return !event.shiftKey && !!(mac ? event.metaKey : event.ctrlKey)
  return key === 'o' && !!event.shiftKey && !!(event.metaKey || event.ctrlKey)
}
export const installedApp = () => matchMedia('(display-mode: standalone)').matches
/** The keys that open a session here, as shown in the sidebar. */
export const newSessionKeys = (mac, installed) =>
  (mac ? '⌘' : 'Ctrl ') + (installed ? 'N' : mac ? '⇧O' : 'Shift O')
export function panelShortcut(event) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    !event.shiftKey ||
    !(event.ctrlKey || event.metaKey)
  )
    return
  return panelKeys.find(({ digit }) => event.code === 'Digit' + digit || event.key === digit)?.panel
}
export function panelState(panel, left, right) {
  if (panel === 'left') return { left: !left, right }
  if (panel === 'right') return { left, right: !right }
  const visible = !left && !right
  return { left: visible, right: visible }
}
