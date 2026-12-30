import { turnMarkdown } from '../../core/attachments.ts'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Ellipsis,
  FilePlus2,
  GitFork,
  MessageSquareMore,
  Pencil,
  Reply,
  RotateCcw,
} from 'lucide-react'
import type { Turn } from '../../core/types.ts'
import type { Store } from '../store.ts'
import { labelOf } from '../models.ts'
import { accessOf } from '../session.ts'
import { beginEdit } from '../editor.ts'
import { Avatar } from './Avatar'
import './message-menu.css'

const followUps = [
  {
    label: 'Ask for critique',
    icon: MessageSquareMore,
    prompt: 'Critique this suggestion and propose a practical fix.',
  },
  {
    label: 'Build on this',
    icon: GitFork,
    prompt: 'Build on this suggestion with a concrete next step.',
  },
]
type FollowUp = (typeof followUps)[number]
type Props = { store: Store; turn: Turn; again?: boolean }

export function MessageMenu({ store, turn, again }: Props) {
  const moveFocus = useRef(false)
  const name = labelOf(store.session, turn.author)
  async function copy() {
    try {
      await navigator.clipboard.writeText(turn.text)
      store.toast('Copied')
    } catch {
      store.toast('Couldn’t copy this message. Select the text to copy it.')
    }
  }
  return (
    <span className="msg-actions">
      {turn.text && (
        <button type="button" title="Copy" aria-label="Copy message" onClick={copy}>
          <Copy />
        </button>
      )}
      <button
        type="button"
        title="Reply"
        aria-label={'Reply to ' + name}
        onClick={() => {
          if (store.viewOnly()) return
          store.session.quoteId = turn.id
          store.save()
          document.querySelector<HTMLTextAreaElement>('#input')?.focus()
        }}
      >
        <Reply />
      </button>
      {again && turn.author === 'You' && (
        <button type="button" title="Edit" aria-label="Edit message" onClick={() => store.edit(turn)}>
          <Pencil />
        </button>
      )}
      {again && turn.author !== 'You' && !turn.error && (
        <button
          type="button"
          title="Try again"
          aria-label={'Ask ' + name + ' to try again'}
          onClick={() => store.redo(turn)}
        >
          <RotateCcw />
        </button>
      )}
      {/* A failed reply has nothing to build on, so it has no menu. */}
      {!turn.error && (
        <Menu.Root
          modal={false}
          onOpenChange={(open) => {
            if (open) moveFocus.current = false
          }}
        >
          <Menu.Trigger
            type="button"
            title="More"
            aria-label={'More actions for ' + name + ' message'}
          >
            <Ellipsis size={18} />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              className="action-menu"
              align="start"
              sideOffset={5}
              collisionPadding={10}
              hideWhenDetached
              loop
              onCloseAutoFocus={(e) => {
                if (moveFocus.current) e.preventDefault()
              }}
            >
              <Actions
                store={store}
                turn={turn}
                transferFocus={() => {
                  moveFocus.current = true
                }}
              />
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
    </span>
  )
}

// Read the current team only while the menu is mounted. A message can outlive
// the profiles that originally participated in its session.
function Actions({ store, turn, transferFocus }: Props & { transferFocus: () => void }) {
  useSyncExternalStore(store.subscribe, store.getSnapshot)
  const session = store.session
  const view = accessOf(session) === 'view'
  const peers =
    turn.author === 'You' || turn.error
      ? []
      : store.pool.team.filter(
          (a) => a.handle !== turn.author && session.team.some((m) => m.handle === a.handle),
        )
  const [action, setAction] = useState<FollowUp>()
  const focusTarget = useRef<HTMLDivElement>(null)
  const previous = useRef<FollowUp>(undefined)
  useLayoutEffect(() => {
    if (action !== previous.current) focusTarget.current?.focus({ preventScroll: true })
    previous.current = action
  }, [action])
  function reply(to: string, task: FollowUp) {
    session.quoteId = turn.id
    store.input('@' + labelOf(session, to) + ' ' + task.prompt + ' ' + session.input)
    transferFocus()
    const input = document.querySelector<HTMLTextAreaElement>('#input')
    input?.focus()
  }
  function addToDraft() {
    if (store.viewOnly() || turn.error || store.active?.draft !== undefined) return
    if (session.workingDraft === undefined) beginEdit(session)
    const draft = session.workingDraft || ''
    const gap = !draft || draft.endsWith('\n\n') ? '' : draft.endsWith('\n') ? '\n' : '\n\n'
    session.workingDraft = draft + gap + turnMarkdown(turn)
    transferFocus()
    store.right = true
    store.save()
  }
  if (action && peers.length > 0) {
    const back = () => setAction(undefined)
    return (
      <Menu.Group
        aria-label={action.label}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault()
            back()
          }
        }}
      >
        <Menu.Item
          className="menu-return"
          onSelect={(e) => {
            e.preventDefault()
            back()
          }}
        >
          <ChevronLeft />
          {action.label}
        </Menu.Item>
        <Menu.Separator />
        {peers.map((peer, i) => (
          <Menu.Item
            ref={i === 0 ? focusTarget : undefined}
            key={peer.handle}
            textValue={labelOf(session, peer.handle)}
            onSelect={() => reply(peer.handle, action)}
          >
            <Avatar family={peer.family} />
            <span className="truncate">{labelOf(session, peer.handle)}</span>
          </Menu.Item>
        ))}
      </Menu.Group>
    )
  }
  return (
    <>
      <Menu.Item
        disabled={view || !!turn.error || store.active?.draft !== undefined}
        onSelect={addToDraft}
      >
        <FilePlus2 />
        Add to synthesis
      </Menu.Item>
      {peers.length > 0 && (
        <>
          <Menu.Separator />
          {followUps.map((task) => {
            const Icon = task.icon
            const single = peers.length === 1 ? peers[0] : undefined
            return (
              <Menu.Item
                key={task.label}
                ref={previous.current === task ? focusTarget : undefined}
                disabled={view}
                aria-label={single ? task.label + ' · ' + labelOf(session, single.handle) : task.label}
                onSelect={(e) => {
                  if (single) return reply(single.handle, task)
                  e.preventDefault()
                  setAction(task)
                }}
              >
                <Icon />
                {task.label}
                {single ? (
                  <span className="menu-end" title={labelOf(session, single.handle)}>
                    <Avatar family={single.family} />
                  </span>
                ) : (
                  <ChevronRight className="menu-end" />
                )}
              </Menu.Item>
            )
          })}
        </>
      )}
    </>
  )
}
