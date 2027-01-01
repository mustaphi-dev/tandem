import { useState, useRef, useLayoutEffect, useEffect, type RefObject } from 'react'
import {
  ArrowUp,
  Check,
  ChevronDown,
  Mic,
  Pencil,
  Plug,
  Reply,
  Search,
  Square,
  UsersRound,
  X,
} from 'lucide-react'
import { builtin, type Agent } from '../../core/types.ts'
import {
  memberNames,
  member,
  candidates,
  route,
  replaceMention,
  mentionRange,
  type Range,
  definition,
  exactName,
  labelOf,
} from '../models.ts'
import type { ConnectedModel, Setup } from '../store.ts'
import { connectedModels, sessionNames } from '../library.js'
import type { ComposerStore } from '../home.ts'
import { accessOf } from '../session.ts'
import { supportsImages } from '../openrouter.ts'
import { canRecord, useSpeech } from '../speech.ts'
import { commandChoices, commandRange } from '../workspace.js'
import { files } from '../live-files.ts'
import { AttachmentList, AttachmentMenu, LinkedTools, useAttachments } from './Attachments'
import { Avatar } from './Avatar'
import { Recorder } from './Recorder'
import { IconButton } from './ui/button'
export function Picker({ store, close }: { store: ComposerStore; close: () => void }) {
  const s = store.session,
    pool = store.pool,
    names: string[] = sessionNames(s, pool)
  const [query, setQuery] = useState(store.picker || '')
  const q = query.trim().toLowerCase().replace(/^@/, '')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function dismiss(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node) && !(e.target as Element).closest('.target')) close()
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [])
  const account = (a: { accountId?: string }) =>
    store.db.accounts.find((acc) => acc.id === a.accountId)?.name
  const match = (a: Agent) =>
    [
      a.handle,
      a.name,
      a.family,
      definition(a.family)?.provider,
      definition(a.family)?.alias,
      account(a),
      pool.roles[a.handle]?.name,
    ].some((name) => name?.toLowerCase().includes(q))
  function row(agent: Agent, setup?: Setup) {
    const { family, handle, accountId } = agent,
      checked = names.includes(handle)
    const action = setup?.status === 'signin' ? 'Sign in' : 'Configure'
    // A model that is ready says whose account it uses. One that needs setup also says why it can't be used.
    const name = accountId ? exactName(agent) : family
    const from = accountId === builtin.id ? 'Included' : account(agent)
    const info = !setup
      ? name === agent.name
        ? from
        : agent.name
      : (accountId
          ? [setup.status === 'signin' ? 'Offline' : 'Unavailable', account(agent)]
          : [definition(family)?.provider]
        )
          .filter(Boolean)
          .join(' · ')
    return (
      <div key={handle} className="pick-row">
        <button
          type="button"
          role={setup ? 'button' : 'checkbox'}
          aria-label={(setup ? action + ' ' : '') + name}
          aria-checked={setup ? undefined : checked}
          title={[name, info].filter(Boolean).join(' · ')}
          onClick={() => {
            if (setup) {
              const mention = store.pendingMention
              close()
              store.navigate('integrations', { ...setup, mention })
              return
            }
            store.choose(checked ? names.filter((n) => n !== handle) : [...names, handle])
          }}
        >
          <Avatar family={family} />
          <span className="pick-name">
            <b className="truncate">{name}</b>
            <small className="truncate">{info}</small>
          </span>
          {setup ? (
            <span className="pick-action">{action}</span>
          ) : (
            <span className="pick-box">
              <Check size={13} />
            </span>
          )}
        </button>
        {!setup && !(checked && names.length === 1) && (
          <button
            className="pick-only"
            aria-label={'Select only ' + name}
            onClick={() => {
              store.choose([handle])
              close()
            }}
          >
            Only
          </button>
        )}
      </div>
    )
  }
  const isModel = (a: Agent, m: ConnectedModel) => a.accountId === m.accountId && a.modelId === m.modelId
  // Fixed while the picker is open, so a model ticked under More models stays where it was.
  const [more] = useState(() =>
    store.signedOut
      ? []
      : (connectedModels(store.db.accounts) as ConnectedModel[]).filter(
          (m) => !pool.team.some((a) => isModel(a, m)),
        ),
  )
  // The ones selected when the list opened come first, in the order they answer. A tick moves nothing.
  const [top] = useState(names)
  const place = (a: Agent) => (top.includes(a.handle) ? top.indexOf(a.handle) : top.length)
  // With a photo attached, only models that can read it are offered. Ticked ones stay, to untick.
  const photo = s.attachments?.some((a) => a.kind === 'image')
  const reads = (m: { accountId?: string; modelId?: string }) => !photo || supportsImages(m)
  const ready = pool.team
    .filter((a) => match(a) && (reads(a) || names.includes(a.handle)) && !more.some((m) => isModel(a, m)))
    .toSorted((a, b) => place(a) - place(b))
  const extra = more.filter(
    (m) =>
      (reads(m) || pool.team.some((a) => isModel(a, m) && names.includes(a.handle))) &&
      [m.name, m.family, m.provider, m.modelId, account(m)].some((x) => x?.toLowerCase().includes(q)),
  )
  // A family nobody has can't be set up here once the person has connected an account.
  const own = store.db.accounts.some((a) => a.id !== builtin.id)
  const setup = pool.setup.filter(
    ({ agent }) =>
      match(agent) && (agent.accountId || (!own && !more.some((m) => m.family === agent.family))),
  )
  function extraRow(m: ConnectedModel) {
    const agent = pool.team.find((a) => isModel(a, m))
    const checked = !!agent && names.includes(agent.handle)
    return (
      <div key={m.accountId + m.modelId} className="pick-row">
        <button
          type="button"
          role="checkbox"
          aria-label={m.name + ', ' + (m.accountId === builtin.id ? 'Included' : account(m))}
          aria-checked={checked}
          title={m.name}
          onClick={() => {
            if (!agent) return store.addModel(m)
            store.choose(checked ? names.filter((n) => n !== agent.handle) : [...names, agent.handle])
          }}
        >
          <Avatar family={m.family} />
          <span className="pick-name full">
            <b className="truncate">{m.name}</b>
            <small className="truncate">{m.accountId === builtin.id ? 'Included' : account(m)}</small>
          </span>
          <span className="pick-box">
            <Check size={13} />
          </span>
        </button>
      </div>
    )
  }
  return (
    <div
      id="pop"
      ref={ref}
      role="dialog"
      aria-label="Session models"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          close()
          return
        }
        const els = Array.from(
          ref.current!.querySelectorAll<HTMLElement>('input,.pick-row>button:first-child'),
        )
        const i = els.indexOf(e.target as HTMLElement)
        if (e.key === 'Enter' && !i) els[1]?.click()
        if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
          e.preventDefault()
          els[Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1))]?.focus()
        }
      }}
    >
      <div className="team-picker">
        <label className="pick-filter">
          <Search className="icon" size={16} />
          <input
            type="search"
            autoFocus={matchMedia('(pointer:fine)').matches}
            aria-label="Find a model"
            placeholder="Find a model"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="pick-list">
          {ready.map((a) => row(a))}
          {!!ready.length && !!extra.length && <p className="pick-group">More models</p>}
          {extra.map(extraRow)}
          {!!(ready.length + extra.length) && !!setup.length && <p className="pick-group">Set up</p>}
          {setup.map((o) => row(o.agent, o))}
          {!ready.length && !extra.length && !setup.length && (
            <p className="pick-empty">
              {photo ? 'No matching models read photos' : 'No matching models'}
            </p>
          )}
        </div>
        <div className="pick-foot">
          {!store.signedOut && (
            <button onClick={() => store.navigate('integrations', undefined, 'Models')}>
              <Plug size={16} />
              Integrations
            </button>
          )}
          <button data-pick="clear" disabled={!s.team.length} onClick={() => store.choose([])}>
            Clear
          </button>
          <button data-pick="done" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
// The slash command list.
export function CommandList({
  items,
  index,
  choose,
}: {
  items: { name: string; description: string }[]
  index: number
  choose: (i: number) => void
}) {
  return (
    <div
      id="mentions"
      className="commands"
      role="listbox"
      aria-label="How this message runs"
      onMouseDown={(e) => e.preventDefault()}
    >
      {items.map((item, i) => (
        <button
          key={item.name}
          type="button"
          tabIndex={-1}
          role="option"
          id={'suggest-' + i}
          aria-selected={index === i}
          onClick={() => choose(i)}
        >
          <strong>/{item.name}</strong>
          <span className="command-note">{item.description}</span>
        </button>
      ))}
    </div>
  )
}
/**
 * One slim row until the text needs a second line, then a taller box with the controls underneath.
 * It is measured in the slim shape every time, so deleting text brings the slim row back.
 */
export function useCapsule(input: RefObject<HTMLTextAreaElement | null>, content: string, tall = false) {
  useLayoutEffect(() => {
    const el = input.current
    const box = el?.closest<HTMLElement>('.writebox')
    if (!el || !box) return
    const fit = () => {
      delete box.dataset.tall
      el.style.height = 'auto'
      const wraps = !!el.value && el.scrollHeight > parseFloat(getComputedStyle(el).lineHeight) * 1.5
      if (tall || wraps) box.dataset.tall = ''
      el.style.height = el.value ? el.scrollHeight + 'px' : ''
      // Once it scrolls, a new line at the end stays in view.
      if (el.selectionStart === el.value.length) el.scrollTop = el.scrollHeight
    }
    fit()
    let width = box.clientWidth
    const observer = new ResizeObserver(() => {
      if (box.clientWidth === width) return
      width = box.clientWidth
      fit()
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [input, content, tall])
}
export function insertCommand(text: string, slash: Range, name: string) {
  const value = text.slice(0, slash.start) + '/' + name + ' ' + text.slice(slash.end).replace(/^\s*/, '')
  return { value, caret: slash.start + name.length + 2 }
}
// The message box, used in a session and on the homepage. `prompt` replaces its placeholder.
export function Composer({ store, prompt }: { store: ComposerStore; prompt?: string }) {
  const s = store.session,
    pool = store.pool,
    input = useRef<HTMLTextAreaElement>(null)
  const uploads = useAttachments(store)
  const speech = useSpeech(s.id, (text) => store.input(text), store.toast)
  const empty = !s.input.trim() && !files(s.attachments).length
  const talk = empty && !speech.listening && canRecord
  const send = () => {
    if (uploads.busy) return
    if (speech.listening) speech.stop(() => store.send())
    else store.send()
  }
  // The box is hidden while recording, so it takes focus after the next paint.
  const edit = () => requestAnimationFrame(() => input.current?.focus())
  const discard = () => {
    speech.drop()
    store.input('')
    edit()
  }
  const [dragging, setDragging] = useState(false)
  const [range, setRange] = useState<Range | null>(null),
    [slash, setSlash] = useState<Range | null>(null),
    [index, setIndex] = useState(0)
  const slashItems = slash ? commandChoices(slash.query) : []
  // A bare @ offers this session's models. Typing a name also finds saved ones that can join it.
  const starting: string[] = sessionNames(s, pool)
  const joins = (handle: string) => handle !== 'all' && !starting.includes(handle)
  const items = range
    ? candidates(pool, range.query)
        .filter((a) => (a.handle === 'all' ? s.team.length : range.query || !joins(a.handle)))
        .sort((a, b) => Number(joins(a.handle)) - Number(joins(b.handle)))
    : []
  const team = s.team.length ? s.team : pool.team.filter((a) => starting.includes(a.handle))
  const asked = { ...s, team, setup: pool.setup }
  const { keys, unknown } = route(asked, s.input)
  const label =
    unknown.length && !range
      ? 'Check mention'
      : !keys.length
        ? 'Models'
        : keys.length === 1
          ? labelOf(asked, keys[0])
          : '' // The icons say it.
  const composer = useRef<HTMLDivElement>(null)
  const menuOpen = store.picker !== null || !!range || !!slash
  useLayoutEffect(() => {
    const host = composer.current
    if (!host || !menuOpen) return
    const fit = () => {
      const box = host.getBoundingClientRect()
      const screen = window.visualViewport
      const top = screen?.offsetTop || 0
      const height = screen?.height || window.innerHeight
      const above = box.top - top - 12
      const tight = above < 234
      host.dataset.placement = tight ? 'sheet' : 'above'
      host.style.setProperty('--menu-space', Math.floor(tight ? height - 26 : above) + 'px')
      host.style.setProperty('--menu-floor', Math.max(0, window.innerHeight - height - top) + 12 + 'px')
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(host)
    window.visualViewport?.addEventListener('resize', fit)
    window.visualViewport?.addEventListener('scroll', fit)
    return () => {
      observer.disconnect()
      window.visualViewport?.removeEventListener('resize', fit)
      window.visualViewport?.removeEventListener('scroll', fit)
    }
  }, [menuOpen, store.picker !== null, store.right, s.team.length > 0, s.messages.length > 0])
  const quote = s.messages.find((m) => s.quoteId === m.id)
  const view = accessOf(s) === 'view'
  const phone = matchMedia('(max-width:600px)').matches
  const close = () => {
    store.picker = null
    store.pendingMention = undefined
    store.refresh()
    input.current?.focus()
  }
  function display(el: HTMLTextAreaElement) {
    const collapsed = el.selectionEnd === el.selectionStart
    const command = collapsed ? commandRange(el.value, el.selectionStart) : null
    if (command) {
      setSlash(command)
      setRange(null)
      setIndex(0)
      return
    }
    setSlash(null)
    const token = mentionRange(el.value, el.selectionStart, pool.labels.values())
    setRange(collapsed ? token : null)
    setIndex(0)
  }
  function chooseSlash(i: number) {
    const choice = slashItems[i]
    if (!slash || !choice) return
    const { value, caret } = insertCommand(s.input, slash, choice.name)
    setSlash(null)
    store.input(value, caret)
    requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.setSelectionRange(caret, caret)
    })
  }
  function choose(i: number) {
    if (slash) return chooseSlash(i)
    setRange(null)
    if (!range) return
    if (!items[i]) {
      store.pendingMention = { ...range, draft: s.input }
      store.picker = range.query
      store.refresh()
      return
    }
    const { value, caret } = replaceMention(s.input, range, items[i].label)
    store.input(value, caret)
    requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.setSelectionRange(caret, caret)
    })
  }
  useCapsule(
    input,
    s.input + label + keys.length + speech.listening,
    !!quote || !!files(s.attachments).length,
  )
  useLayoutEffect(() => {
    document.getElementById('suggest-' + index)?.scrollIntoView({ block: 'nearest' })
  }, [index, range, slash])
  return (
    <div id="composer" ref={composer}>
      {store.picker !== null && <Picker store={store} close={close} />}
      {slash && store.picker === null && !!slashItems.length && (
        <CommandList items={slashItems} index={index} choose={chooseSlash} />
      )}
      {range && !slash && store.picker === null && (
        <div
          id="mentions"
          role="listbox"
          aria-label="Mention a model"
          onMouseDown={(e) => e.preventDefault()}
        >
          {items.length ? (
            items.map((item, i) => {
              const a = member(pool, item.handle)
              return (
                <button
                  key={item.handle}
                  tabIndex={-1}
                  role="option"
                  id={'suggest-' + i}
                  aria-selected={index === i}
                  onClick={() => choose(i)}
                >
                  {a ? <Avatar family={a.family} /> : <UsersRound size={18} />}
                  <strong>@{item.label}</strong>
                  <span className="truncate">
                    {!a ? 'Session models' : joins(a.handle) ? 'Add to session' : a.name}
                  </span>
                </button>
              )
            })
          ) : (
            <button role="option" id="suggest-0" aria-selected onClick={() => choose(0)}>
              <Plug size={16} />
              Configure models
            </button>
          )}
        </div>
      )}
      <LinkedTools store={store} />
      <div
        className={'writebox' + (dragging ? ' drop-files' : '')}
        onPaste={(e) => {
          const { files } = e.clipboardData
          if (files.length) {
            e.preventDefault()
            void uploads.upload(Array.from(files))
          } else if (e.target === input.current && uploads.paste(e.clipboardData.getData('text/plain')))
            e.preventDefault()
        }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false)
        }}
        onDrop={(e) => {
          setDragging(false)
          if (!e.dataTransfer.files.length) return
          e.preventDefault()
          void uploads.upload(Array.from(e.dataTransfer.files))
        }}
      >
        <AttachmentList items={s.attachments} session={s} remove={uploads.remove} />
        {store.editing && (
          <div className="quoting">
            <Pencil size={16} />
            <span className="truncate">Editing your message</span>
            <IconButton label="Cancel edit" onClick={() => store.cancelEdit?.()}>
              <X size={16} />
            </IconButton>
          </div>
        )}
        {quote && (
          <div className="quoting">
            <Reply size={16} />
            <span className="truncate">Replying to {labelOf(s, quote.author)}</span>
            <IconButton
              label="Cancel reply"
              onClick={() => {
                delete s.quoteId
                store.save()
              }}
            >
              <X size={16} />
            </IconButton>
          </div>
        )}
        <textarea
          id="input"
          rows={1}
          ref={input}
          role="combobox"
          aria-label="Message"
          aria-controls="mentions"
          aria-autocomplete="list"
          aria-expanded={!!range || !!slash}
          aria-activedescendant={range || slash ? 'suggest-' + index : undefined}
          hidden={speech.listening}
          disabled={view}
          placeholder={
            view
              ? 'You can view this session'
              : (!phone && prompt) ||
                (phone
                  ? 'Message'
                  : 'Message ' +
                    (s.team.length === 1 ? labelOf(s, s.team[0].handle) : 'Tandem') +
                    ', or / for commands')
          }
          value={s.input}
          onBlur={() => {
            setRange(null)
            setSlash(null)
          }}
          onClick={(e) => display(e.currentTarget)}
          onChange={(e) => {
            store.input(e.target.value, e.target.selectionStart)
            display(e.target)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (range || (slash && slashItems.length)) {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                setRange(null)
                setSlash(null)
                return
              }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const n = (slash ? slashItems.length : items.length) || 1
                setIndex((index + n + (e.key === 'ArrowDown' ? 1 : -1)) % n)
                return
              }
              if ((e.key === 'Tab' || e.key === 'Enter') && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
                e.preventDefault()
                choose(index)
                return
              }
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              setRange(null)
              send()
            }
          }}
        />
        {speech.listening ? (
          <Recorder
            level={speech.level}
            stopping={speech.stopping}
            loading={speech.loading}
            discard={discard}
            stop={() => speech.stop(edit)}
            send={send}
          />
        ) : (
          <div className="writebar">
            <AttachmentMenu store={store} uploads={uploads} />
            <button
              className="target"
              aria-label={
                'Select models for this session' +
                (s.team.length ? ', ' + s.team.length + ' selected' : '')
              }
              title={view ? 'You can view this session' : keys.join(', ')}
              aria-haspopup="dialog"
              aria-expanded={store.picker !== null}
              disabled={view}
              onClick={() => {
                if (view) return
                if (store.picker !== null) close()
                else {
                  store.picker = unknown[0] || ''
                  store.refresh()
                }
              }}
            >
              {keys.length ? (
                <span className="duo">
                  {keys.slice(0, 3).map((k) => (
                    <Avatar key={k} family={member({ ...s, team }, k)?.family || k} />
                  ))}
                  {keys.length > 3 && <small>+{keys.length - 3}</small>}
                </span>
              ) : (
                <UsersRound size={16} />
              )}
              {label && <span className="truncate">{label}</span>}
              <ChevronDown size={14} />
            </button>
            {store.run ? (
              <IconButton label="Stop responses" className="send stop" onClick={store.stop}>
                <Square size={15} />
              </IconButton>
            ) : (
              <IconButton
                className="send"
                label={talk ? 'Record a message' : 'Send message'}
                disabled={view || uploads.busy || (empty && !canRecord)}
                onClick={talk ? speech.start : send}
              >
                {talk ? <Mic size={21} /> : <ArrowUp size={21} />}
              </IconButton>
            )}
          </div>
        )}
      </div>
      <p className="ai-note" data-fades={s.messages.length ? '' : undefined}>
        Models are AI and can make mistakes
      </p>
    </div>
  )
}
