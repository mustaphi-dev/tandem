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
// Browsers keep Command/Control + N for a new window and never send it to the page.
export function newSessionShortcut(event) {
  return (
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.altKey &&
    event.shiftKey &&
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === 'o'
  )
}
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
