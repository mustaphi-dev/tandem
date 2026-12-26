import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronRight, Settings2, SquarePen } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Session } from '../../core/types.ts'
import { readView, sessionGroups, sorts, type Sort, type View } from '../session.ts'
import type { Store } from '../store.ts'
import { SessionMenu } from './SessionMenu'
import { IconButton } from './ui/button'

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
  function change(next: Partial<View>) {
    const value = { ...view, ...next }
    setView(value)
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {}
  }
  const pinned = store.history.filter((s) => s.pinned)
  const recent = store.history.filter((s) => !s.pinned)
  if (view.sort === 'name') recent.sort((a, b) => a.title.localeCompare(b.title))
  const rows = (sessions: Session[]) =>
    sessions.map((s) => <SessionMenu key={s.id} store={store} session={s} sidebar />)

  function section(name: string, children: ReactNode, actions?: ReactNode) {
    const open = !view.closed.includes(name)
    return (
      <section aria-label={name}>
        <div className="side-head">
          <h2>
            <button
              type="button"
              aria-expanded={open}
              onClick={() =>
                change({ closed: open ? [...view.closed, name] : view.closed.filter((n) => n !== name) })
              }
            >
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
      {section(
        'Recents',
        view.sort === 'date'
          ? sessionGroups(recent).map(([label, sessions]) => (
              <div key={label} role="group" aria-label={label}>
                <h3>{label}</h3>
                {rows(sessions)}
              </div>
            ))
          : rows(recent),
        <>
          <Menu.Root modal={false}>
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
              >
                <Menu.RadioGroup value={view.sort} onValueChange={(sort) => change({ sort: sort as Sort })}>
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
          </Menu.Root>
          <IconButton label="New session" onClick={() => store.create()}>
            <SquarePen />
          </IconButton>
        </>,
      )}
    </div>
  )
}
