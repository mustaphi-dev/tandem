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
  // Adding a model that is already in My models, under a second name.
  const [again, setAgain] = useState(false)
  const account = (id?: string) => accounts.find((a) => a.id === id)
  const active = source && connected(source) ? source : ''
  const choices: Model[] = active ? accountModels(active) : catalogue
  const found = (a: Model) =>
    [label(a), a.family, a.provider, 'modelId' in a && a.modelId].some(
      (x) => x && x.toLowerCase().includes(search.toLowerCase().trim()),
    )
  const filtered = choices.filter(found)
  // Which connected account has a model family. The rest need an account of the person's own.
  const holder = (family: string) =>
    online.find((a) => accountModels(a.id).some((m) => m.family === family))
  const others = active ? catalogue.filter((m) => !holder(m.family) && found(m)) : []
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
    setAgain(false)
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
    const target = holder(family)
    if (target) browse(target.id, family)
    else {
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
  // On the model's own page its logo and name are already above the row.
  function row(agent: Agent, onModelPage = false) {
    const { accountId, handle, family } = agent,
      status = profileStatus(agent)
    const a = account(accountId)
    const info = [
      !(onModelPage && status === 'ready') && (agent.name || family),
      accountId !== builtin.id && a?.name,
      status !== 'ready' && (status === 'signin' ? 'Offline' : 'Unavailable'),
      library.roles[handle]?.name,
    ].filter(Boolean)
    return (
      <div className="team-entry" key={handle}>
        {!onModelPage && <Avatar family={family} />}
        <div className="team-text">
          <strong>@{handle}</strong>
          {!!info.length && <small>{info.join(' · ')}</small>}
        </div>
        {status === 'ready' ? (
          !onModelPage && (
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
          )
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
  function card(m: Model) {
    return (
      <button
        className="model-page"
        key={'modelId' in m ? m.modelId : m.family}
        onClick={() => {
          setDetail(m)
          page.current?.scrollTo(0, 0)
        }}
      >
        <Avatar family={m.family} />
        <span className="model-label">{label(m)}</span>
        <span className="provider-label">{m.provider}</span>
        {matches(m).some((a) => profileStatus(a) === 'ready') && (
          <span className="model-added">
            <Check size={15} /> Added
          </span>
        )}
      </button>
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
        {models ? modelPages() : <Tools />}
      </div>
    </section>
  )
  function modelPages() {
    return (
      <>
        {!detail && (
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
        )}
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
              {online.length > 1 && (
                <label className="catalog-source">
                  <Layers size={16} className="icon" />
                  <select
                    aria-label="Model source"
                    value={active}
                    onChange={(e) => browse(e.target.value)}
                  >
                    <option value="">All providers</option>
                    {online.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={15} className="icon" />
                </label>
              )}
            </div>
            <div className="catalog-grid">{filtered.slice(0, limit).map(card)}</div>
            {!filtered.length && !others.length && <p className="catalog-empty">No matching models</p>}
            {filtered.length > limit && (
              <Button className="more-models" variant="outline" onClick={() => setLimit(limit + 36)}>
                Show more models
              </Button>
            )}
            {!!others.length && (
              <>
                <h2 className="catalog-heading">Needs your own account</h2>
                <div className="catalog-grid">{others.map(card)}</div>
              </>
            )}
          </>
        )}
        {tab === 'Explore' && detail && (
          <div className="hub-section model-detail">
            <Button variant="ghost" onClick={() => browse(active || online[0]?.id || '')}>
              <ChevronLeft size={16} />
              All models
            </Button>
            <div className="detail-title">
              <Avatar family={detail.family} />
              <div>
                <h2>{label(detail)}</h2>
                <p>
                  {[
                    detail.provider,
                    'modelId' in detail && active !== builtin.id && account(active)?.name,
                    'pricing' in detail &&
                      (active === builtin.id
                        ? 'Included in your daily allowance'
                        : rate(detail.pricing)),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            {matches(detail).map((agent) => row(agent, true))}
            {!('modelId' in detail) ? (
              <div className="model-paths">
                {dev || holder(detail.family) ? (
                  <Button onClick={() => chooseAccount(detail.family)}>
                    <Plug size={16} />
                    {holder(detail.family) ? 'Browse ' + detail.family + ' models' : 'Connect account'}
                  </Button>
                ) : (
                  <p>
                    {detail.family} isn’t included with Tandem. It needs your own OpenRouter account, and
                    connecting one isn’t available yet.
                  </p>
                )}
              </div>
            ) : matches(detail).length && !selecting && !again ? (
              <Button variant="ghost" className="add-another" onClick={() => setAgain(true)}>
                Add again with another role
              </Button>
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
            {library.team.map((agent) => row(agent))}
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
