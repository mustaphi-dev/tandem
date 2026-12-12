import { useState, type ReactNode } from 'react'
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FilePlus2,
  Reply,
  Trash2,
} from 'lucide-react'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { Avatar } from './Avatar'
import { Markdown } from './Transcript'
import { type Store, download } from '../store.ts'
import { memberNames, member } from '../models.ts'
import { formats, modes, roles, snapshot, titleFrom } from '../workspace.js'
import { exportTranscript } from '../imports/session.js'
import { helpRows } from '../panels.js'
import { BUDGET } from '../../core/prompt.ts'

const titles = {
  roles: 'Model roles',
  context: 'Shared context',
  settings: 'Settings',
  message: 'Message actions',
  session: 'Session options',
  mode: 'Collaboration mode',
  search: 'Search sessions',
  history: 'Version history',
  synthesize: 'Create synthesis',
  confirm: 'Send to live models?',
  help: 'Help & shortcuts',
  delete: 'Delete session?',
  importInfo: 'Import details',
  migrate: 'Bring in previous sessions?',
}
export function Dialogs({ store }: { store: Store }) {
  const { modal, db, session: s, message: m, confirmation: c } = store,
    latest = s.versions.at(-1)
  const names = memberNames(s)
  const [who, setWho] = useState(names.includes(store.activeRole) ? store.activeRole : s.lead)
  const [jobs, setJobs] = useState(() => structuredClone(s.roles))
  const [lead, setLead] = useState(s.lead)
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState(s.lead)
  const [extend, setExtend] = useState(true)
  const [peer, setPeer] = useState(names.find((n) => n !== m?.author) || '')
  const [help, setHelp] = useState('Shortcuts')
  if (!modal) return null
  const close = () => store.show(null)
  const save = () => {
    store.save()
    close()
  }
  const field = (name: string, label: string, value: string, rows = 0) => (
    <label>
      {label}
      {rows ? (
        <textarea name={name} defaultValue={value} rows={rows} maxLength={40000} />
      ) : (
        <input name={name} defaultValue={value} maxLength={200} />
      )}
    </label>
  )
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
  const finish = (children: ReactNode, label: string, submit: (data: Record<string, string>) => void) => (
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
  function reply(kind?: string) {
    if (!m) return
    s.quoteId = m.id
    if (kind) store.input('@' + peer + ' ' + kind + ' ' + s.input)
    save()
    document.getElementById('input')?.focus()
  }
  function content() {
    switch (modal) {
      case 'context':
        return finish(
          <>
            {field('brief', 'Idea or project brief', s.context.brief, 5)}
            {field('audience', 'Audience', s.context.audience)}
            {field('constraints', 'Constraints', s.context.constraints, 3)}
            <label>
              Deliverable
              <input list="formats" name="format" defaultValue={s.context.format} required />
              <datalist id="formats">
                {formats.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </datalist>
            </label>
          </>,
          'Save context',
          ({ brief, audience, constraints, format }) => {
            s.context = { brief, audience, constraints, format }
            if (s.title === 'New session' && brief) s.title = titleFrom(brief)
            save()
          },
        )
      case 'roles': {
        if (!jobs[who])
          return (
            <div className="modal-body">
              <p>Choose models in the session picker.</p>
            </div>
          )
        const job = jobs[who],
          custom = !(job.name in roles)
        function patch(name: string, task: string) {
          setJobs({ ...jobs, [who]: { name, task } })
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
              {select('Role', [...Object.keys(roles), 'Custom'], custom ? 'Custom' : job.name, (v) =>
                patch(v === 'Custom' ? '' : v, roles[v as keyof typeof roles] || ''),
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
            </div>
            {select('First to respond', names, lead, setLead)}
          </>,
          'Save roles',
          () => {
            if (names.some((n) => !jobs[n].name.trim() || !jobs[n].task.trim()))
              return store.toast('Complete each responsibility first.')
            s.roles = jobs
            s.lead = lead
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
      case 'search':
        return (
          <div className="modal-body">
            <input
              type="search"
              placeholder="Search sessions"
              aria-label="Search sessions"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div>
              {db.sessions
                .filter((a) =>
                  [a.title, a.context.brief, ...a.messages.map((m) => m.text)].some((t) =>
                    t.toLowerCase().includes(query.toLowerCase()),
                  ),
                )
                .map((a) => (
                  <button className="option" key={a.id} onClick={() => store.use(a)}>
                    {a.title}
                  </button>
                ))}
            </div>
          </div>
        )
      case 'session':
        return finish(
          <>
            {field('title', 'Session name', s.title)}
            <div>
              <button
                type="button"
                className="option"
                onClick={() => download(exportTranscript(s), s.title + '.json')}
              >
                <Download size={16} />
                Download conversation
              </button>
              <button
                type="button"
                className="option"
                onClick={() =>
                  download(
                    [
                      '# ' + s.title,
                      '## Shared context',
                      ...Object.entries(s.context).map(([k, v]) => k + ' — ' + v),
                      '## Conversation',
                      ...s.messages.map(
                        (m) =>
                          '### ' +
                          m.author +
                          (m.author === 'You'
                            ? ''
                            : ' (' + (m.live ? 'live' : m.manual ? 'imported' : 'simulated') + ')') +
                          '\n\n' +
                          (m.error || m.text),
                      ),
                      '## Synthesis',
                      latest?.text,
                    ].join('\n\n'),
                    s.title + '.md',
                  )
                }
              >
                <BookOpen size={16} />
                Export Markdown
              </button>
              <button
                type="button"
                className="option danger"
                disabled={!!store.active}
                onClick={() => store.show('delete')}
              >
                <Trash2 size={16} />
                Delete session
              </button>
            </div>
          </>,
          'Save',
          (data) => {
            s.title = data.title.trim() || s.title
            save()
          },
        )
      case 'delete':
        return finish(<p>This removes “{s.title}” and its draft versions.</p>, 'Delete', () => {
          db.sessions = db.sessions.filter((t) => t !== s)
          store.writer.remove(s.id)
          if (db.sessions.length) store.use(db.sessions[0])
          else store.create()
        })
      case 'settings':
        return finish(
          <>
            {field('name', 'Display name', db.name)}
            <label className="check">
              <input type="checkbox" name="enter" defaultChecked={db.enter} />
              Enter sends messages
            </label>
            <Button type="button" variant="outline" onClick={store.backup}>
              <Download size={16} />
              Download workspace
            </Button>
            {store.legacy && (
              <button type="button" className="option" onClick={() => store.show('migrate')}>
                Import old workspace
              </button>
            )}
            <a
              className="option"
              href="/signout-with-chatgpt?return_to=/"
              target="_top"
              hidden={db.name === 'Local workspace'}
            >
              Sign out
            </a>
          </>,
          'Save',
          (data) => {
            db.name = data.name.trim() || db.name
            db.enter = !!data.enter
            store.settings()
            close()
          },
        )
      case 'migrate':
        return finish(
          <p>
            Copy this browser’s previous sessions, profiles and drafts to your private Tandem database. The
            original copy stays on this device.
          </p>,
          'Import sessions',
          store.migrate,
        )
      case 'message':
        return (
          m && (
            <div className="modal-body menu-list">
              {peer && m.author !== 'You' && !m.error && (
                <>
                  {select(
                    'Ask',
                    names.filter((n) => n !== m.author),
                    peer,
                    setPeer,
                  )}
                  <button
                    className="option"
                    onClick={() => reply('Critique this suggestion and propose a practical fix.')}
                  >
                    Ask for critique
                  </button>
                  <button
                    className="option"
                    onClick={() => reply('Build on this suggestion with a concrete next step.')}
                  >
                    Build on this
                  </button>
                </>
              )}
              <button className="option" onClick={() => reply()}>
                <Reply size={17} />
                Reply
              </button>
              <button
                className="option"
                disabled={!!m.error || store.active?.draft !== undefined}
                onClick={() => {
                  s.workingDraft = [s.workingDraft ?? latest?.text ?? '# ' + s.title, m.text].join('\n\n')
                  store.right = true
                  save()
                }}
              >
                <FilePlus2 size={17} />
                Add to synthesis
              </button>
              <button
                className="option"
                onClick={() => {
                  void navigator.clipboard.writeText(m.text)
                  close()
                }}
              >
                <Copy size={17} />
                Copy message
              </button>
            </div>
          )
        )
      case 'importInfo':
        return (
          <div className="modal-body">
            <p>
              {m?.author} · {s.imports?.[m?.importId || '']?.label || 'Imported reply'}
            </p>
          </div>
        )
      case 'history':
        return (
          <div className="modal-body versions">
            {s.versions.toReversed().map((v) => (
              <details key={v.number}>
                <summary>
                  <ChevronRight size={15} />v{v.number} · {v.tag}
                  <small>{new Date(v.time).toLocaleDateString()}</small>
                </summary>
                <div className="prose">
                  <Markdown text={v.text} />
                </div>
                {v !== latest && (
                  <Button
                    variant="outline"
                    disabled={!!store.active}
                    onClick={() => {
                      snapshot(s, v.text, 'Restored v' + v.number, v)
                      save()
                    }}
                  >
                    Restore v{v.number}
                  </Button>
                )}
              </details>
            ))}
          </div>
        )
      case 'synthesize':
        return (
          <div className="modal-body">
            {s.team.length > 0 && (
              <>
                <label>
                  Write with
                  <span className="select">
                    <select value={editor} onChange={(e) => setEditor(e.target.value)}>
                      {s.team.map((a) => (
                        <option key={a.handle} value={a.handle}>
                          @{a.handle} · {a.accountId ? 'Live' : 'Simulated'}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} />
                  </span>
                </label>
                <Button onClick={() => store.synthesize(member(s, editor)!)}>Write draft</Button>
                <hr />
              </>
            )}
            <h3>Local compile</h3>
            <p>Combine takeaways without a model call.</p>
            {latest && (
              <label className="check">
                <input type="checkbox" checked={extend} onChange={(e) => setExtend(e.target.checked)} />
                Keep the previous draft
              </label>
            )}
            <Button variant="outline" onClick={() => store.compile(extend)}>
              Compile takeaways
            </Button>
          </div>
        )
      case 'confirm':
        return (
          c &&
          finish(
            <>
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
        const rows = helpRows(db.enter, key)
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
    <Dialog wide={modal === 'history'} title={titles[modal]} close={close}>
      {content()}
    </Dialog>
  )
}
