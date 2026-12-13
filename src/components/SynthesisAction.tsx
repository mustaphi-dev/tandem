import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronUp, RefreshCw, Sparkles } from 'lucide-react'
import { hasSource } from '../editor.ts'
import { isReady } from '../library.js'
import type { Store } from '../store.ts'
import { Avatar } from './Avatar'
import { Button } from './ui/button'
import './message-menu.css'

type Props = {
  store: Store
  state: 'create' | 'update' | 'current'
  combine: (rebuild?: boolean) => void
}

export function SynthesisAction({ store, state, combine }: Props) {
  const s = store.session
  const current = state === 'current'
  const editors = s.team.filter((agent) => isReady(agent, store.db.library))
  const canRebuild = !!s.versions.length && hasSource(s)
  const more = editors.length > 0 || canRebuild
  const title = current
    ? 'No new messages or changes to shared context'
    : state === 'create'
      ? 'Combine takeaways without a model call'
      : 'Add new takeaways to the saved draft without a model call'

  return (
    <div className={'synthesis-action' + (current ? ' current' : '')}>
      <Button title={title} disabled={!!store.run || current} onClick={() => combine()}>
        {current ? <Check size={16} /> : <Sparkles size={16} />}
        {current ? 'Up to date' : state === 'create' ? 'Create synthesis' : 'Update synthesis'}
      </Button>
      {more && (
        <Menu.Root modal={false}>
          <Menu.Trigger
            className="synthesis-more"
            type="button"
            disabled={!!store.run}
            title="More synthesis options"
            aria-label="More synthesis options"
          >
            <ChevronUp size={16} />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              className="action-menu synthesis-menu"
              aria-label="Synthesis options"
              side="top"
              align="end"
              sideOffset={8}
              collisionPadding={10}
              hideWhenDetached
              loop
              onCloseAutoFocus={(event) => {
                if (store.modal || store.run) event.preventDefault()
              }}
            >
              {editors.length > 0 && (
                <Menu.Group>
                  <Menu.Label className="writer-label">Write with</Menu.Label>
                  {editors.map((agent) => (
                    <Menu.Item key={agent.handle} onSelect={() => store.synthesize(agent)}>
                      <Avatar family={agent.family} />
                      <span className="truncate">{agent.handle}</span>
                      <small>{agent.accountId ? 'Live' : 'Simulated'}</small>
                    </Menu.Item>
                  ))}
                </Menu.Group>
              )}
              {editors.length > 0 && canRebuild && <Menu.Separator />}
              {canRebuild && (
                <Menu.Item onSelect={() => combine(true)}>
                  <RefreshCw />
                  Rebuild from chat
                </Menu.Item>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
    </div>
  )
}
