import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronUp, ListChecks, RefreshCw, Sparkles } from 'lucide-react'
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
  // The lead model edits by default. Combining takeaways locally stays available without a model.
  const editors = s.team
    .filter((agent) => isReady(agent, store.db.library))
    .sort((a, b) => Number(b.handle === s.lead) - Number(a.handle === s.lead))
  const writer = editors[0]
  const canRebuild = !!s.versions.length && hasSource(s)
  const more = editors.length > 0 || canRebuild
  const title = current
    ? 'No new messages or changes to shared context'
    : writer
      ? '@' +
        writer.handle +
        (state === 'create' ? ' writes the first draft' : ' proposes changes for you to review')
      : state === 'create'
        ? 'Combine takeaways without a model call'
        : 'Add new takeaways to the saved draft without a model call'

  return (
    <div className={'synthesis-action' + (current ? ' current' : '')}>
      <Button
        title={title}
        disabled={!!store.run || current}
        onClick={() => (writer ? store.synthesize(writer) : combine())}
      >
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
                      <small>Live</small>
                    </Menu.Item>
                  ))}
                </Menu.Group>
              )}
              {editors.length > 0 && (!current || canRebuild) && <Menu.Separator />}
              {editors.length > 0 && !current && (
                <Menu.Item onSelect={() => combine()}>
                  <ListChecks />
                  Combine takeaways
                </Menu.Item>
              )}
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
