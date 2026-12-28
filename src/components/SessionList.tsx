import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronRight, Settings2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import type { Session } from '../../core/types.ts'
import { readView, sorts, type Sort, type View } from '../session.ts'
import type { Store } from '../store.ts'
import { SessionMenu } from './SessionMenu'

// How this browser shows the sidebar. Not synced, like the start screen's motion setting.
const key = 'tandem.sidebar'
function savedView() {
  try {
    return readView(localStorage.getItem(key))
  } catch {
    return readView(null)
  }
}

export function SessionList({ store }: { store: Store }) {
  const [view, setView] = useState(savedView)
  const clicked = useRef(false)
  function change(next: Partial<View>) {
    const value = { ...view, ...next }
    setView(value)
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {}
  }
  const pinned = store.history.filter((s) => s.pinned)
  // The new session on screen is marked above, and joins the list once it has a message.
  const recent = store.history.filter((s) => !s.pinned && !(store.starting && s === store.session))
  if (view.sort === 'name') recent.sort((a, b) => a.title.localeCompare(b.title))
  const rows = (sessions: Session[]) =>
    sessions.map((s) => <SessionMenu key={s.id} store={store} session={s} sidebar />)

  const toggle = (name: string) =>
    change({
      closed: view.closed.includes(name)
        ? view.closed.filter((n) => n !== name)
        : [...view.closed, name],
    })
  function section(
    name: string,
    children: ReactNode,
    actions?: ReactNode,
    open = !view.closed.includes(name),
    press = () => toggle(name),
  ) {
    return (
      <section aria-label={name}>
        <div className="side-head">
          <h2>
            <button type="button" aria-expanded={open} onClick={press}>
              {name}
              <ChevronRight />
            </button>
          </h2>
          {actions}
        </div>
        {open && children}
      </section>
    )
  }
  return (
    <div id="history">
      {pinned.length > 0 && section('Pinned', rows(pinned))}
      {store.lock.count > 0 &&
        section(
          'Locked',
          rows(store.lockedSessions),
          undefined,
          store.lockOpen,
          () => void (store.lockOpen ? store.closeLocked() : store.show('lock')),
        )}
      {section(
        'Recents',
        rows(recent),
        <Menu.Root modal={false} onOpenChange={(open) => open && (clicked.current = false)}>
          <Menu.Trigger className="iconbtn muted" title="Sort recents" aria-label="Sort recents">
            <Settings2 />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              className="action-menu"
              aria-label="Sort recents"
              align="start"
              sideOffset={5}
              collisionPadding={10}
              loop
              onPointerDown={() => (clicked.current = true)}
              // Focus sent back after a click counts as keyboard focus, and would keep the button showing.
              onCloseAutoFocus={(event) => clicked.current && event.preventDefault()}
            >
              <Menu.RadioGroup
                value={view.sort}
                onValueChange={(sort) => change({ sort: sort as Sort })}
              >
                {Object.entries(sorts).map(([value, label]) => (
                  <Menu.RadioItem key={value} value={value}>
                    {label}
                    <Menu.ItemIndicator className="menu-end">
                      <Check />
                    </Menu.ItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>,
      )}
    </div>
  )
}
