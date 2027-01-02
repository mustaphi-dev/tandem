import type { ReactNode } from 'react'
import { ChevronLeft, Menu } from 'lucide-react'
import type { Store } from '../store.ts'
import { IconButton } from './ui/button'

/** The top line of Integrations, Files and Settings. What the page offers first goes at its end. */
export function HubHead({
  store,
  title,
  children,
}: {
  store: Store
  title: string
  children?: ReactNode
}) {
  return (
    <div className="hub-title">
      <IconButton label="Open sidebar" className="reopen" onClick={() => store.toggle('left')}>
        <Menu />
      </IconButton>
      <IconButton
        label={store.page === 'accounts' ? 'Back to settings' : 'Back to workspace'}
        onClick={store.back}
      >
        <ChevronLeft />
      </IconButton>
      <h1>{title}</h1>
      {children}
    </div>
  )
}
