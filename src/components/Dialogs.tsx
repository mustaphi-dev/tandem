import { savedCover, coverSource } from '../../core/images.ts'
import { useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, ChevronRight, Search } from 'lucide-react'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { Avatar } from './Avatar'
import { AIBadge, Markdown } from './Transcript'
import type { Store } from '../store.ts'
import { memberNames } from '../models.ts'
import { accessOf } from '../session.ts'
import { modes, roles } from '../workspace.js'
import { helpRows } from '../panels.js'
import { BUDGET } from '../../core/prompt.ts'

const titles = {
  roles: 'Model roles',
  mode: 'Collaboration mode',
  search: 'Search sessions',
  history: 'Version history',
  confirm: 'Send to live models?',
  help: 'Help & shortcuts',
  importInfo: 'Import details',
}
export function Dialogs({ store }: { store: Store }) {
  const { modal, session: s, message: m, confirmation: c } = store,
    latest = s.versions.at(-1)
  const names = memberNames(s)
  const [who, setWho] = useState(names.includes(store.activeRole) ? store.activeRole : s.lead)
  const [jobs, setJobs] = useState(() => structuredClone(s.roles))
  const [customHandles, setCustomHandles] = useState<string[]>([])
  const [lead, setLead] = useState(s.lead)
  const [query, setQuery] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const [help, setHelp] = useState('Shortcuts')
  if (!modal) return null
  const close = () => store.show(null)
  const save = () => {
    store.save()
    close()
  }
  const select = (label: string, values: string[], value: string, change?: (v: string) => void) => (
    <label>
      {label}
      <span className="select">
        <select name={label} defaultValue={value} onChange={(e) => change?.(e.target.value)}>
          {values.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <ChevronDown size={15} />
      </span>
    </label>
  )
  const finish = (
    children: ReactNode,
    label: string,
    submit: (data: Record<string, string>) => void,
  ) => (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
      }}
    >
      <div className="modal-body">{children}</div>
      <footer className="modal-footer">
        <Button variant="ghost" type="button" onClick={close}>
          Cancel
        </Button>
        <Button type="submit">{label}</Button>
      </footer>
    </form>
  )
  function content() {
    switch (modal) {
      case 'roles': {
        if (!jobs[who])
          return (
            <div className="modal-body">
              <Button variant="outline" onClick={() => store.navigate('integrations', undefined, 'Models')}>
                Integrations
              </Button>
            </div>
          )
        const job = jobs[who] || { name: '', task: '' },
          custom = customHandles.includes(who) || (!!job.name && !(job.name in roles)),
          none = !custom && !job.name
        function patch(name: string, task: string) {
          setJobs({ ...jobs, [who]: { name, task } })
        }
        function chooseRole(v: string) {
          setCustomHandles((current) =>
            v === 'Custom'
              ? [...new Set([...current, who])]
              : current.filter((handle) => handle !== who),
          )
          patch(
            v === 'None' || v === 'Custom' ? '' : v,
            v === 'None' || v === 'Custom' ? '' : roles[v as keyof typeof roles] || '',
          )
        }
        return finish(
          <>
            <div className="model-selector">
              {s.team.map((a) => (
                <button
                  key={a.handle}
                  type="button"
                  aria-pressed={a.handle === who}
                  onClick={() => setWho(a.handle)}
                >
                  <Avatar family={a.family} />
                  {a.handle}
                </button>
              ))}
            </div>
            <div key={who} className="role-page">
              {select(
                'Role',
                ['None', ...Object.keys(roles), 'Custom'],
                none ? 'None' : custom ? 'Custom' : job.name,
                chooseRole,
              )}
              {custom && (
                <label>
                  Role name
                  <input
                    required
                    maxLength={50}
                    value={job.name}
                    onChange={(e) => patch(e.target.value, job.task)}
                  />
                </label>
              )}
              {!none && (
                <label>
                  Responsibility
                  <textarea
                    required
                    rows={4}
                    maxLength={750}
                    value={job.task}
                    onChange={(e) => patch(job.name, e.target.value)}
                  />
                </label>
              )}
            </div>
            {select('First to respond', names, lead, setLead)}
          </>,
          'Save roles',
          () => {
            if (
              names.some((n) => {
                const name = jobs[n]?.name.trim() || ''
                const task = jobs[n]?.task.trim() || ''
                if (customHandles.includes(n)) return !(name && task)
                return (name || task) && !(name && task)
              })
            )
              return store.toast('Complete each responsibility first.')
            if (accessOf(s) === 'view')
              return store.toast('You can view this session. Ask the owner for edit access.')
            s.roles = Object.fromEntries(
              names.map((n) => [
                n,
                { name: jobs[n]?.name.trim() || '', task: jobs[n]?.task.trim() || '' },
              ]),
            )
            s.lead = lead
            store.writer.modelsChanged(s)
            save()
          },
        )
      }
      case 'mode':
        return (
          <div className="modal-body menu-list">
            {Object.entries(modes).map(([mode, [, description]]) => (
              <button
                className="option"
                key={mode}
                onClick={() => {
                  if (store.viewOnly()) return
                  s.mode = mode
                  save()
                }}
              >
                <span>
                  {mode}
                  <small>{description}</small>
                </span>
                {mode === s.mode && <Check size={17} />}
              </button>
            ))}
          </div>
        )
      case 'search': {
        const found = store.history.filter((a) =>
          [a.title, a.context.brief, ...a.messages.map((m) => m.text)].some((t) =>
            t.toLowerCase().includes(query.trim().toLowerCase()),
          ),
        )
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (found[0]) store.use(found[0])
            }}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
              e.preventDefault()
              const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('input, .palette-list button')]
              const at = stops.indexOf(document.activeElement as HTMLElement)
              // The first result is already marked while typing, so Down moves to the second.
              const next = e.key === 'ArrowUp' ? at - 1 : at === 0 ? 2 : at + 1
              stops[Math.min(stops.length - 1, Math.max(0, next))]?.focus()
            }}
          >
            <label className="palette-field">
              <Search size={18} />
              <input
                ref={searchInput}
                type="search"
                placeholder="Search sessions"
                aria-label="Search sessions"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="palette-list">
              {found.map((a, i) => (
                <button
                  type="button"
                  key={a.id}
                  className={i ? '' : 'first'}
                  onClick={() => store.use(a)}
                >
                  <span className="truncate">{a.title}</span>
                  <small>
                    {new Date(a.updated).toLocaleDateString([], { day: 'numeric', month: 'short' })}
                  </small>
                </button>
              ))}
              {!found.length && <p role="status">{query ? 'No matching sessions' : 'No sessions yet'}</p>}
            </div>
          </form>
        )
      }
      case 'importInfo':
        return (
          <div className="modal-body">
            <p>
              {m?.author} · {s.imports?.[m?.importId || '']?.label || 'Imported reply'}
            </p>
            {m?.by && <p>Imported by {m.by}</p>}
          </div>
        )
      case 'history':
        return (
          <div className="modal-body versions">
            {s.versions.toReversed().map((v) => (
              <details key={v.number}>
                <summary>
                  <ChevronRight size={15} />v{v.number} · {v.tag}
                  {v.tag.startsWith('Synthesis') && <AIBadge />}
                  <small>{new Date(v.time).toLocaleDateString()}</small>
                </summary>
                <div className="prose">
                  {savedCover(s, v) && (
                    <img
                      loading="lazy"
                      className="cover"
                      src={coverSource(s, savedCover(s, v))}
                      alt="Cover"
                    />
                  )}
                  <Markdown text={v.text} session={s} />
                </div>
                {v !== latest && accessOf(s) === 'owner' && (
                  <Button
                    variant="outline"
                    disabled={!!store.active || s.workingDraft !== undefined || !!s.proposal}
                    onClick={() => store.restore(v)}
                  >
                    Restore v{v.number}
                  </Button>
                )}
              </details>
            ))}
          </div>
        )
      case 'confirm':
        return (
          c &&
          finish(
            <>
              {!!c.attachments?.length && (
                <p className="cost-files">
                  {c.attachments.join(' · ')}
                  {c.shortened && (
                    <>
                      <br />
                      Long files shortened to fit.
                    </>
                  )}
                  {c.hasPhotos && (
                    <>
                      <br />
                      Image charges may apply.
                    </>
                  )}
                </p>
              )}
              {c.rows.map((row) => (
                <div className="cost" key={row.handle}>
                  <b>
                    @{row.handle} · {row.account}
                  </b>
                  <p>
                    {row.size.toLocaleString()} characters · {row.price}
                  </p>
                </div>
              ))}
              <p>
                OpenRouter receives the brief, relevant turns and draft. Later prompts may grow to{' '}
                {BUDGET.toLocaleString()} characters as replies arrive.
              </p>
            </>,
            c.kind === 'reply' ? 'Send message' : 'Write draft',
            c.action,
          )
        )
      case 'help': {
        const key = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
        const rows = helpRows(key)
        return (
          <div className="modal-body">
            <div className="panel-tabs">
              {['Shortcuts', 'Quick guide'].map((t) => (
                <button key={t} aria-selected={help === t} onClick={() => setHelp(t)}>
                  {t}
                </button>
              ))}
            </div>
            {help === 'Shortcuts'
              ? rows.keys.map(([label, ...keys]) => (
                  <div className="panel-entry keybinding" key={label}>
                    {label}
                    <span>
                      {keys.map((k) => (
                        <kbd key={k}>{k}</kbd>
                      ))}
                    </span>
                  </div>
                ))
              : rows.guide.map(([, title, detail]) => (
                  <div className="panel-entry" key={title}>
                    <span className="panel-text">
                      <strong>{title}</strong>
                      <span>{detail}</span>
                    </span>
                  </div>
                ))}
          </div>
        )
      }
    }
  }
  return (
    <Dialog
      wide={modal === 'history'}
      palette={modal === 'search'}
      title={titles[modal]}
      initialFocus={modal === 'search' ? searchInput : undefined}
      close={close}
    >
      {content()}
    </Dialog>
  )
}
