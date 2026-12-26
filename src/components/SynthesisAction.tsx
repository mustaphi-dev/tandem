import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronRight, ChevronUp, FileText, ListChecks } from 'lucide-react'
import { isReady } from '../library.js'
import { defaultFormats } from '../session.ts'
import type { Store } from '../store.ts'
import { Avatar } from './Avatar'
import { Button } from './ui/button'
import './message-menu.css'

type Props = {
  store: Store
  state: 'create' | 'update' | 'current'
  combine: () => void
}

export function SynthesisAction({ store, state, combine }: Props) {
  const s = store.session
  const current = state === 'current'
  // The lead model edits by default. Combining takeaways locally stays available without a model.
  const editors = s.team
    .filter((agent) => isReady(agent, store.db.library))
    .sort((a, b) => Number(b.handle === s.lead) - Number(a.handle === s.lead))
  const writer = editors[0]
  const more = editors.length > 0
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
      {current ? (
        <span className="synthesis-state" title={title}>
          <Check size={16} /> Up to date
        </span>
      ) : (
        <Button
          title={title}
          disabled={!!store.run}
          onClick={() => (writer ? store.synthesize(writer) : combine())}
        >
          {state === 'create' ? 'Create synthesis' : 'Update synthesis'}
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
                      <span className="truncate">{agent.handle}</span>
                      <small>{agent.name}</small>
                    </Menu.Item>
                  ))}
                </Menu.Group>
              )}
              <Menu.Separator />
              <Menu.Sub>
                <Menu.SubTrigger>
                  <FileText />
                  Write as
                  <small className="truncate">{s.context.format}</small>
                  <ChevronRight />
                </Menu.SubTrigger>
                <Menu.Portal>
                  <Menu.SubContent className="action-menu" sideOffset={6} collisionPadding={10}>
                    <Menu.RadioGroup
                      value={s.context.format}
                      onValueChange={(format) => {
                        s.context = { ...s.context, format }
                        store.save(s)
                      }}
                    >
                      {[...new Set([...defaultFormats, s.context.format])]
                        .filter(Boolean)
                        .map((format) => (
                          <Menu.RadioItem key={format} value={format}>
                            <span className="truncate">{format}</span>
                            <Menu.ItemIndicator className="menu-end">
                              <Check />
                            </Menu.ItemIndicator>
                          </Menu.RadioItem>
                        ))}
                    </Menu.RadioGroup>
                  </Menu.SubContent>
                </Menu.Portal>
              </Menu.Sub>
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
