import { useState, useEffect, useRef } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  Check,
  Search,
  Plug,
  Copy,
  X,
  Layers,
  ExternalLink,
  Menu,
} from 'lucide-react'
import { catalogue, memberNames, nextHandle, addMember, removeMember } from '../models.ts'
import { accountModels, connect, connected, developer, disconnect, type Variant } from '../openrouter.ts'
import { role, roles, manualPrompt } from '../workspace.js'
import { manualSession, profileStatus } from '../library.js'
import type { Store } from '../store.ts'
import { builtin, type Agent, type Account } from '../../core/types.ts'
import { rate } from '../../core/prompt.ts'
import { Avatar } from './Avatar'
import { Tools } from './Tools'
import { Button, IconButton } from './ui/button'
type Model = Variant | (typeof catalogue)[number]
const label = (m: Model) => ('name' in m ? m.name : m.family)
export function Integrations({ store }: { store: Store }) {
  const { db, setup } = store,
    { accounts, library } = db
  const fromSettings = store.page === 'accounts'
  const dev = developer()
  const models = store.hub === 'Models'
  const [tab, setTab] = useState(fromSettings || setup?.status === 'signin' ? 'Accounts' : 'Explore')
  const [search, setSearch] = useState(''),
    [limit, setLimit] = useState(36)
  const online = accounts.filter((a) => connected(a.id))
  const [source, setSource] = useState(setup ? setup.agent.accountId || '' : online[0]?.id || '')
  const [familyFilter, setFamilyFilter] = useState('')
  const [detail, setDetail] = useState<Model | undefined>(
    setup?.status === 'configure' ? catalogue.find((a) => a.family === setup.agent.family) : undefined,
  )
  const [pending, setPending] = useState<AbortController>(),
    [error, setError] = useState('')
  const [selecting, setSelecting] = useState(!!setup)
  const account = (id?: string) => accounts.find((a) => a.id === id)
  const active = source && connected(source) ? source : ''
  const choices: Model[] = active ? accountModels(active) : catalogue
  const filtered = choices.filter((a) =>
    [label(a), a.family, a.provider, 'modelId' in a && a.modelId].some(
      (x) => x && x.toLowerCase().includes(search.toLowerCase().trim()),
    ),
  )
  const matches = (m: Model) =>
    library.team.filter(
      (a) =>
        a.family === m.family &&
        (a.accountId || '') === active &&
        (!active || ('modelId' in m && a.modelId === m.modelId)),
    )
  const page = useRef<HTMLElement>(null)
  function change(t: string) {
    setTab(t)
    setDetail(undefined)
    setFamilyFilter('')
    setSearch('')
    setLimit(36)
    setSelecting(false)
    setError('')
    page.current?.scrollTo(0, 0)
  }
  function browse(id: string, family = '') {
    change('Explore')
    setSource(id)
    if (family) {
      setSearch(family)
      setSelecting(!!setup && setup.agent.family === family)
    }
  }
  function chooseAccount(family: string) {
    if (online.length) {
      const target =
        online.find((a) => accountModels(a.id).some((m) => m.family === family)) || online[0]
      browse(target.id, family)
    } else {
      change('Accounts')
      setFamilyFilter(family)
    }
  }
  async function authorize(a: Account) {
    if (pending) return
    const controller = new AbortController()
    setTab('Accounts')
    setPending(controller)
    setError('')
    try {
      await connect(a.id, controller.signal)
      if (!account(a.id)) accounts.push(a)
      store.settings()
      if (setup?.agent.accountId === a.id && profileStatus(setup.agent) === 'ready') {
        store.configured(setup.agent.handle, setup)
        return
      }
      browse(a.id, familyFilter)
      store.toast('Connected ' + a.name)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(undefined)
    }
  }
  useEffect(() => () => pending?.abort(), [pending])
  function row(agent: Agent) {
    const { accountId, handle, family } = agent,
      status = profileStatus(agent)
    const a = account(accountId)
    return (
      <div className="team-entry" key={handle}>
        <Avatar family={family} />
        <div className="team-text">
          <strong>@{handle}</strong>
          <small>
            {agent.name || family} ·{' '}
            {a
              ? a.name +
                ' · ' +
                (status === 'ready' ? 'Live' : status === 'signin' ? 'Offline' : 'Unavailable')
              : 'Unavailable'}
          </small>
        </div>
        {library.roles[handle]?.name && <span className="team-role">{library.roles[handle].name}</span>}
        {status === 'ready' ? (
          <IconButton
            data-act="prompt"
            label={'Copy prompt for ' + handle}
            onClick={() => {
              const prompt = manualPrompt(manualSession(store.session, library, handle), handle)
              void navigator.clipboard.writeText(prompt).then(() => store.toast('Copied prompt'))
            }}
          >
            <Copy size={16} />
          </IconButton>
        ) : (
          <Button
            variant="outline"
            onClick={() => (a && status === 'signin' ? authorize(a) : browse(accountId || ''))}
          >
            {status === 'signin' ? 'Sign in' : 'Configure'}
          </Button>
        )}
        <IconButton
          data-hub="remove"
          label={'Remove ' + handle + ' from My models'}
          disabled={!!store.run}
          onClick={() => {
            removeMember(library, handle)
            store.settings()
          }}
        >
          <X size={17} />
        </IconButton>
      </div>
    )
  }
  function save(fields: FormData) {
    if (!detail || !('modelId' in detail)) return
    const handle = String(fields.get('handle')).trim()
    if (!active || !accountModels(active).some((m) => m.modelId === detail.modelId))
      return setError('Sign in to this account again.')
    const agent: Agent = {
      handle,
      family: detail.family,
      accountId: active,
      modelId: detail.modelId,
      name: detail.name,
      pricing: detail.pricing,
    }
    try {
      addMember(library, agent, role(String(fields.get('role'))))
      store.configured(handle, selecting ? setup : undefined)
      if (!selecting) change('team')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <section ref={page} id="integrations" aria-label="Integrations">
      <header className="hub-nav">
        <IconButton label="Open sidebar" className="reopen" onClick={() => store.toggle('left')}>
          <Menu />
        </IconButton>
        <Button
          variant="ghost"
          className="back-session"
          aria-label={fromSettings ? 'Back to settings' : 'Back to workspace'}
          onClick={store.back}
        >
          <ChevronLeft size={17} />
          <span className="truncate">{fromSettings ? 'Settings' : 'Workspace'}</span>
        </Button>
      </header>
      <div className="hub-view">
        <div className="hub-heading">
          <h1>Integrations</h1>
          {models && dev && tab !== 'Accounts' && !detail && (
            <Button onClick={() => change('Accounts')}>
              <Plug size={16} />
              Connect account
            </Button>
          )}
        </div>
        <div className="hub-tabs">
          {(['Tools', 'Models'] as const).map((part) => (
            <button
              key={part}
              disabled={!!pending}
              aria-pressed={part === store.hub}
              onClick={() => {
                store.hub = part
                store.refresh()
              }}
            >
              {part}
            </button>
          ))}
        </div>
        {models ? modelPages() : <Tools store={store} />}
      </div>
    </section>
  )
  function modelPages() {
    return (
      <>
        <div className="hub-filter">
          {['Explore', 'team', ...(dev ? ['Accounts'] : [])].map((t) => (
            <button key={t} disabled={!!pending} aria-pressed={t === tab} onClick={() => change(t)}>
              {t === 'team' ? (
                <>My models {library.team.length > 0 && <span>{memberNames(library).length}</span>}</>
              ) : (
                t
              )}
            </button>
          ))}
        </div>
        {tab === 'Explore' && !detail && (
          <>
            <div className="hub-tools">
              <label className="model-search">
                <Search className="icon" size={17} />
                <input
                  type="search"
                  aria-label="Search models or providers"
                  placeholder="Search models"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              {!!online.length && (
                <label className="catalog-source">
                  <Layers size={16} className="icon" />
                  <select
                    aria-label="Model source"
                    value={active}
                    onChange={(e) =>
                      e.target.value === 'connect' ? change('Accounts') : browse(e.target.value)
                    }
                  >
                    <option value="">All providers</option>
                    {online.map((a) => (
                      <option key={a.id} value={a.id}>
                        Live · {a.name}
                      </option>
                    ))}
                    {dev && <option value="connect">Connect account…</option>}
                  </select>
                  <ChevronDown size={15} className="icon" />
                </label>
              )}
            </div>
            <div className="catalog-grid">
              {filtered.slice(0, limit).map((m) => {
                const added = matches(m).some((a) => profileStatus(a) === 'ready')
                function view() {
                  setDetail(m)
                  page.current?.scrollTo(0, 0)
                }
                return (
                  <article className="model-card" key={'modelId' in m ? m.modelId : m.family}>
                    <button className="model-page" aria-label={'View ' + label(m)} onClick={view}>
                      <Avatar family={m.family} />
                      <span className="model-label">{label(m)}</span>
                      <span className="provider-label">{m.provider}</span>
                    </button>
                    <button
                      className={'model-add' + (added ? ' present' : '')}
                      onClick={view}
                      aria-label={(added ? 'Manage ' : 'Configure ') + label(m)}
                    >
                      {added ? (
                        <>
                          <Check size={15} /> Added
                        </>
                      ) : (
                        'Configure'
                      )}
                    </button>
                  </article>
                )
              })}
            </div>
            {!filtered.length && <p className="catalog-empty">No matching models</p>}
            {filtered.length > limit && (
              <Button className="more-models" variant="outline" onClick={() => setLimit(limit + 36)}>
                Show more models
              </Button>
            )}
          </>
        )}
        {tab === 'Explore' && detail && (
          <div className="hub-section model-detail">
            <Button variant="ghost" onClick={() => change('Explore')}>
              <ChevronLeft size={16} />
              All models
            </Button>
            <div className="detail-title">
              <Avatar family={detail.family} />
              <div>
                <h2>{label(detail)}</h2>
                <p>
                  {detail.provider}
                  {active ? ' · Live with ' + account(active)?.name : ''}
                </p>
              </div>
            </div>
            {'pricing' in detail && (
              <p>{active === builtin.id ? 'Included in your daily allowance' : rate(detail.pricing)}</p>
            )}
            {matches(detail).map(row)}
            {!('modelId' in detail) ? (
              <div className="model-paths">
                <Button onClick={() => chooseAccount(detail.family)}>
                  <Plug size={16} />
                  {online.length ? 'Browse live models' : 'Connect account'}
                </Button>
              </div>
            ) : (
              <form
                className="profile-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  save(new FormData(e.currentTarget))
                }}
              >
                <label>
                  Mention name
                  <div className="handle-field">
                    <span>@</span>
                    <input
                      name="handle"
                      maxLength={24}
                      required
                      defaultValue={nextHandle(
                        library,
                        detail.family,
                        active === builtin.id ? '' : account(active)?.name,
                      )}
                    />
                  </div>
                </label>
                <label>
                  Role
                  <span className="select">
                    <select name="role" defaultValue={detail.role}>
                      {Object.keys(roles).map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                    <ChevronDown size={16} />
                  </span>
                </label>
                <Button type="submit">{selecting ? 'Save and select' : 'Add to My models'}</Button>
              </form>
            )}
          </div>
        )}
        {tab === 'team' && (
          <div className="hub-section">
            {library.team.map(row)}
            <Button variant="ghost" className="add-another accent" onClick={() => change('Explore')}>
              Add models
            </Button>
          </div>
        )}
        {tab === 'Accounts' && (
          <div className="hub-section accounts">
            {accounts
              .filter((a) => a.id !== builtin.id)
              .map((a) => (
                <div className="account-row" key={a.id}>
                  <div className="team-text">
                    <strong>{a.name}</strong>
                    <small>OpenRouter · {connected(a.id) ? 'Connected' : 'Offline'}</small>
                  </div>
                  <Button
                    disabled={!!pending}
                    variant="outline"
                    onClick={() => (connected(a.id) ? browse(a.id) : authorize(a))}
                  >
                    {connected(a.id) ? 'Browse' : 'Sign in'}
                  </Button>
                  <Button
                    disabled={!!store.run || !!pending}
                    variant="ghost"
                    onClick={async () => {
                      try {
                        if (connected(a.id)) await disconnect(a.id)
                        else {
                          if (library.team.some((m) => m.accountId === a.id))
                            return setError('Remove this account’s saved models first.')
                          await disconnect(a.id)
                          db.accounts = accounts.filter((m) => m !== a)
                        }
                        store.settings()
                      } catch (e) {
                        setError((e as Error).message)
                      }
                    }}
                  >
                    {connected(a.id) ? 'Disconnect' : 'Remove'}
                  </Button>
                </div>
              ))}
            <div className="detail-title">
              <Avatar family="OpenRouter" />
              <div>
                <h2>OpenRouter</h2>
                <p>Suggested key limit $1 · Expires in 1 day by default</p>
              </div>
            </div>
            {pending ? (
              <div className="connect-form">
                <span role="status">Waiting for OpenRouter…</span>
                <Button variant="outline" onClick={() => pending.abort()}>
                  Cancel
                </Button>
              </div>
            ) : (
              <form
                className="connect-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  const name = String(new FormData(e.currentTarget).get('name')).trim()
                  if (!name || accounts.some((a) => a.name.toLowerCase() === name.toLowerCase()))
                    return setError('Choose a unique account name.')
                  void authorize({ id: crypto.randomUUID(), name })
                }}
              >
                <label>
                  Account name
                  <input name="name" maxLength={32} placeholder="Personal or work" required />
                </label>
                <Button>Connect with OpenRouter</Button>
              </form>
            )}
            <p className="account-hint">
              Check both settings on OpenRouter. API usage is billed separately from chat subscriptions.
              Keys are encrypted on the server.
            </p>
            <div className="account-links">
              <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
                Manage keys <ExternalLink size={14} />
              </a>
              <a href="https://openrouter.ai/models" target="_blank" rel="noreferrer">
                Model pricing <ExternalLink size={14} />
              </a>
            </div>
          </div>
        )}
        {error && (
          <p className="hub-error" role="alert">
            {error}
          </p>
        )}
      </>
    )
  }
}
