import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronUp, ListChecks } from 'lucide-react'
import { formatOf } from '../../core/files.ts'
import type { Agent } from '../../core/types.ts'
import { drawsOnly } from '../openrouter.ts'
import { isReady } from '../library.js'
import { exactName, labelOf } from '../models.ts'
import { defaultFormats } from '../session.ts'
import type { Store } from '../store.ts'
import { Avatar } from './Avatar'
import { Button } from './ui/button'
import './message-menu.css'

type Props = {
  store: Store
  state: 'empty' | 'create' | 'update' | 'current'
  combine: () => void
}

// What this session's synthesis is written as. Every session has its own.
export function FormatPicker({ store }: { store: Store }) {
  const s = store.session
  const { format } = s.context
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className="format-picker" disabled={!!store.run} aria-label={'Format: ' + format}>
        <span className="truncate">{format}</span>
        <ChevronUp size={16} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="action-menu"
          aria-label="Synthesis format"
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={10}
          loop
        >
          <Menu.RadioGroup
            value={format}
            onValueChange={(next) => {
              s.context = { ...s.context, format: next }
              store.save(s)
            }}
          >
            {[...new Set([...defaultFormats, ...s.versions.map(formatOf), format])].filter(Boolean).map((name) => (
              <Menu.RadioItem key={name} value={name}>
                <span className="truncate">{name}</span>
                <Menu.ItemIndicator className="menu-end">
                  <Check />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

export function SynthesisAction({ store, state, combine }: Props) {
  const s = store.session
  const current = state === 'current'
  const empty = state === 'empty'
  // The model that answers first edits by default. Combining takeaways locally stays available without a model.
  const own = s.team.filter((agent) => isReady(agent, store.db.library) && !drawsOnly(agent))
  const other = s.team.length && !own.length ? store.standIn((a) => !drawsOnly(a)) : undefined
  const editors = other ? [other] : own
  const writer = editors[0]
  // The exact model. The same model twice, such as from two accounts, has a number in its label.
  const nameOf = (agent: Agent) => {
    const label = labelOf(s, agent.handle)
    return label.startsWith(exactName(agent)) ? label : exactName(agent)
  }
  const more = editors.length > 0 && !empty
  const title = current
    ? 'No new messages or changes to shared context'
    : empty
      ? 'Send a message first'
      : writer
        ? labelOf(s, writer.handle) +
          (state === 'create' ? ' writes the first draft' : ' proposes changes for you to review')
        : state === 'create'
          ? 'Combine takeaways without a model call'
          : 'Add new takeaways to the saved draft without a model call'

  return (
    <div className={'synthesis-action' + (current ? ' current' : '')}>
      {current ? (
        <span className="synthesis-state" title={title}>
          <Check size={16} /> Up to date
        </span>
      ) : (
        <Button
          title={title}
          disabled={!!store.run || empty}
          onClick={() => (writer ? store.synthesize(writer) : combine())}
        >
          {state === 'update' ? 'Update synthesis' : 'Create synthesis'}
        </Button>
      )}
      {more && (
        <Menu.Root modal={false}>
          <Menu.Trigger
            className="synthesis-more"
            type="button"
            disabled={!!store.run}
            title="More synthesis options"
            aria-label={current ? 'Rewrite, more synthesis options' : 'More synthesis options'}
          >
            {current && 'Rewrite'}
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
                      <span>{nameOf(agent)}</span>
                    </Menu.Item>
                  ))}
                </Menu.Group>
              )}
              {editors.length > 0 && !current && <Menu.Separator />}
              {editors.length > 0 && !current && (
                <Menu.Item onSelect={() => combine()}>
                  <ListChecks />
                  Combine takeaways
                </Menu.Item>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
    </div>
  )
}
