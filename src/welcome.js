import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { Welcome } from './components/Welcome.tsx'
import { takeIdea, keepIdea } from './idea.ts'

// Landing and workspace share the same history. Leave the workspace mounted so
// returning home doesn't interrupt an active conversation.
/**
 * @param {{open: () => void, home: () => void, title: () => string, signedOut?: boolean,
 * begin?: (text: string, mode?: string) => void,
 * defaults?: () => {defaultMode: string, families: string[]}}} options
 */
export function mountWelcome({ open, begin, home, title, signedOut = false, defaults }) {
  const page = document.getElementById('welcome')
  const workspace = document.getElementById('workspace')
  const landing = createRoot(page)
  const routes = ['#workspace', '#signup', '#integrations', '#settings', '#accounts']

  function render() {
    const inside = routes.includes(location.hash)
    workspace.inert = !inside
    page.hidden = inside
    document.title = inside ? title() : 'Tandem — AI workspace'
    if (inside) {
      landing.render(null)
      open()
      return
    }
    home()
    page.scrollTop = 0
    // Back from sign-in restores the idea for editing and cancels auto-send.
    const draft = signedOut ? takeIdea(sessionStorage) : null
    landing.render(
      createElement(Welcome, {
        signedOut,
        ...defaults?.(),
        draft,
        enter,
        start(text, mode) {
          if (signedOut) keepIdea(sessionStorage, text, mode)
          enter()
          if (!signedOut) begin?.(text, mode)
        },
      }),
    )
  }
  function enter(signup = false) {
    history.pushState(null, '', signup ? '#signup' : '#workspace')
    render()
  }
  window.addEventListener('hashchange', render)
  render()
  return () => {
    window.removeEventListener('hashchange', render)
    landing.unmount()
  }
}
