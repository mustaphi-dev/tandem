import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { Welcome } from './components/Welcome.tsx'
import { takeIdea, keepIdea } from './idea.ts'
import { HomeDraft } from './home.ts'

// Landing and workspace share the same history. Leave the workspace mounted so
// returning home doesn't interrupt an active conversation.
/**
 * Without a store the visitor is signed out, so the idea waits in this tab until they sign in.
 * @param {{open: () => void, home: () => void, title: () => string, store?: import('./store.ts').Store}} options
 */
export function mountWelcome({ open, home, title, store }) {
  const page = document.getElementById('welcome')
  const workspace = document.getElementById('workspace')
  const landing = createRoot(page)
  const routes = ['#workspace', '#signup', '#integrations', '#settings', '#accounts', '#files']
  /** @type {HomeDraft | undefined} */
  let draft

  function render() {
    const inside = routes.includes(location.hash)
    workspace.inert = !inside
    page.hidden = inside
    // The browser's own bar follows the page. Everything before the workspace is black.
    document
      .querySelector('meta[name=theme-color]')
      ?.setAttribute(
        'content',
        inside && store ? getComputedStyle(document.body).backgroundColor : '#070708',
      )
    document.title = inside ? title() : 'Tandem — AI workspace'
    if (inside) {
      landing.render(null)
      open()
      return
    }
    home()
    page.scrollTop = 0
    // Back from sign-in restores the idea for editing and cancels auto-send.
    const kept = store ? null : takeIdea(sessionStorage)
    draft ??= new HomeDraft({
      store,
      draft: kept,
      begin(idea) {
        if (store) draft = undefined
        else keepIdea(sessionStorage, idea.text, idea.mode, idea)
        enter()
        store?.create(idea.text, idea.mode, idea)
      },
      navigate(...target) {
        enter()
        store?.navigate(...target)
      },
    })
    landing.render(createElement(Welcome, { home: draft, enter }))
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
