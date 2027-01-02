import { useState, useEffect, useRef } from 'react'
import { ChevronDown, ChevronLeft, KeyRound, Search, Plug, X, Layers, Menu, Shapes } from 'lucide-react'
import {
  addMember,
  catalogue,
  exactName,
  nextHandle,
  offered,
  removeMember,
} from '../models.ts'
import {
  accountModels,
  accountName,
  connect,
  connected,
  connectKey,
  disconnect,
  keyLimit,
  refreshAccount,
  type Variant,
} from '../openrouter.ts'
import { role, roles } from '../workspace.js'
import { connectedModels, profileStatus } from '../library.js'
import type { Store } from '../store.ts'
import { builtin, type Agent, type Account } from '../../core/types.ts'
import { providerOf, providers, type Provider } from '../../core/providers.ts'
import { rate } from '../../core/prompt.ts'
import { Avatar } from './Avatar'
import { Tools } from './Tools'
import { Button, IconButton } from './ui/button'
// A model on a connected account, or a family nobody has connected yet.
type Model = (Variant & { accountId: string }) | (typeof catalogue)[number]
/** What is left on the person's key. Says nothing when OpenRouter does not answer. */
function KeyLimit({ id }: { id: string }) {
  const [text, setText] = useState('')
  useEffect(() => {
    let open = true
    keyLimit(id)
      .then(({ left, limit, expiresAt }) => {
        const ends =
          expiresAt &&
          'expires ' +
            new Date(expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
        const spend = limit ? left + ' of ' + limit + ' left' : 'No spending limit'
        if (open) setText([spend, ends].filter(Boolean).join(' · '))
      })
      .catch(() => {})
    return () => {
      open = false
    }
  }, [id])
  return <>{text && ' · ' + text}</>
}
const label = (m: Model) => ('name' in m ? m.name : m.family)
export function Integrations({ store }: { store: Store }) {
  const { db, setup } = store,
    { accounts, library } = db
  const fromSettings = store.page === 'accounts'
  const models = store.hub === 'Models'
  const [tab, setTab] = useState(fromSettings || setup?.status === 'signin' ? 'Accounts' : 'Explore')
  const [search, setSearch] = useState(''),
    [limit, setLimit] = useState(36)
  const online = accounts.filter((a) => connected(a.id))
  const own = accounts.filter((a) => a.id !== builtin.id)
  const [source, setSource] = useState(setup?.agent.accountId || '')
  // Empty shows every type. A model that writes and draws is under both.
  const [type, setType] = useState<'' | 'Text' | 'Images'>('')
  const [familyFilter, setFamilyFilter] = useState('')
  const [detail, setDetail] = useState<Model | undefined>(
    setup?.status === 'configure' ? catalogue.find((a) => a.family === setup.agent.family) : undefined,
  )
  const [pending, setPending] = useState<AbortController>(),
    [error, setError] = useState('')
  // Where the key of an account that was just disconnected can be deleted.
  const [left, setLeft] = useState<{ name: string; keys: string }>()
  // The account whose API key is being typed.
  const [typing, setTyping] = useState<Account>()
  const [selecting, setSelecting] = useState(!!setup)
  // Adding a model that is already added, under a second name.
  const [again, setAgain] = useState(false)
  const account = (id?: string) => accounts.find((a) => a.id === id)
  // Empty shows the models of every connected account.
  const active = source && connected(source) ? source : ''
  const choices: Model[] = connectedModels(online.filter((a) => !active || a.id === active))
  const draws = (m: Model) => 'drawing' in m && !!m.drawing
  const fits = (m: Model) =>
    !type || (type === 'Images' ? draws(m) : !('writes' in m) || m.writes)
  const found = (a: Model) =>
    [label(a), a.family, a.provider, 'modelId' in a && a.modelId].some(
      (x) => x && x.toLowerCase().includes(search.toLowerCase().trim()),
    )
  const matches = (m: Model) =>
    library.team.filter(
      (a) =>
        a.family === m.family &&
        ('modelId' in m ? a.accountId === m.accountId && a.modelId === m.modelId : !a.accountId),
    )
  const added = (m: Model) => matches(m).some((a) => profileStatus(a) === 'ready')
  // What is added comes first, so it is found without a list of its own.
  const filtered = choices.filter((m) => found(m) && fits(m)).sort((a, b) => Number(added(b)) - Number(added(a)))
  // Added models that no connected account offers now have no card, so they get a row.
  const broken = library.team.filter(
    (a) =>
      profileStatus(a) !== 'ready' &&
      (!active || a.accountId === active) &&
      [a.handle, a.name, a.family].some((x) => x?.toLowerCase().includes(search.toLowerCase().trim())),
  )
  // Which connected account has a model family. The rest need an account of the person's own.
  const holder = (family: string) =>
    online.find((a) => accountModels(a.id).some((m) => m.family === family))
  // OpenRouter has them all, so connecting again would not add a family that it does not have.
  const others = own.some((a) => connected(a.id) && !providerOf(a.id))
    ? []
    : offered.filter((m) => !holder(m.family) && found(m) && fits(m))
  const placeholder = models ? 'Search models' : 'Search tools'
  const page = useRef<HTMLDivElement>(null)
  function change(t: string) {
    setTab(t)
    setDetail(undefined)
    setAgain(false)
    setFamilyFilter('')
    setSearch('')
    setType('')
    setLimit(36)
    setSelecting(false)
    setError('')
    setLeft(undefined)
    setTyping(undefined)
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
    else connectNew(family)
  }
  function connectNew(family = familyFilter) {
    change('Accounts')
    setFamilyFilter(family)
    void authorize({ id: crypto.randomUUID(), name: accountName(accounts) }, family)
  }
  function typeKey({ id, name }: Provider, family = '') {
    change('Accounts')
    setFamilyFilter(family)
    setTyping({ id: id + '-' + crypto.randomUUID(), name: accountName(accounts, name) })
  }
  const problem = error && (
    <p className="hub-error" role="alert">
      {error}
    </p>
  )
  /** Opens OpenRouter's sign-in, or asks for the API key of an account that has one. */
  async function authorize(a: Account, family = familyFilter, key = '') {
    if (pending) return
    const provider = providerOf(a.id)
    if (provider && !key) {
      change('Accounts')
      setFamilyFilter(family)
      return setTyping(a)
    }
    const controller = new AbortController()
    setTab('Accounts')
    setPending(controller)
    setError('')
    setLeft(undefined)
    try {
      await (provider ? connectKey(a.id, key, controller.signal) : connect(a.id, controller.signal))
      setTyping(undefined)
      // Saved before its models load, so a connected account always shows.
      if (!account(a.id)) accounts.push(a)
      store.settings()
      await refreshAccount(a.id, controller.signal)
      if (setup?.agent.accountId === a.id && profileStatus(setup.agent) === 'ready') {
        store.configured(setup.agent.handle, setup)
        return
      }
      browse(a.id, family)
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
      exactName(agent) !== agent.name && (agent.name || family),
      accountId === builtin.id ? 'Included' : a?.name,
      status !== 'ready' && (status === 'signin' ? 'Offline' : 'Unavailable'),
      library.roles[handle]?.name,
    ].filter(Boolean)
    return (
      <div className="team-entry" key={handle}>
        {!onModelPage && <Avatar family={family} />}
        <div className="team-text">
          <strong>{exactName(agent)}</strong>
          {!!info.length && <small>{info.join(' · ')}</small>}
        </div>
        {status !== 'ready' && (
          <Button
            variant="outline"
            onClick={() => (a && status === 'signin' ? authorize(a) : browse(accountId || ''))}
          >
            {status === 'signin' ? 'Sign in' : 'Configure'}
          </Button>
        )}
        <IconButton
          data-hub="remove"
          label={'Remove ' + exactName(agent)}
          disabled={!!store.runs.size}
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
        key={'modelId' in m ? m.accountId + ' ' + m.modelId : m.family}
        onClick={() => {
          setDetail(m)
          page.current?.scrollTo(0, 0)
        }}
      >
        <Avatar family={m.family} />
        <span className="model-label">{label(m)}</span>
        <span className="provider-label">
          {m.provider}
          {!active &&
            online.length > 1 &&
            'modelId' in m &&
            ' · ' + (m.accountId === builtin.id ? 'Included' : account(m.accountId)?.name)}
        </span>
        {added(m) && <small>Added</small>}
      </button>
    )
  }
  function save(fields: FormData) {
    if (!detail || !('modelId' in detail)) return
    const handle = String(fields.get('handle')).trim() || nextHandle(library, detail.family)
    if (!accountModels(detail.accountId).some((m) => m.modelId === detail.modelId))
      return setError('Sign in to this account again.')
    const agent: Agent = {
      handle,
      family: detail.family,
      accountId: detail.accountId,
      modelId: detail.modelId,
      name: detail.name,
      pricing: detail.pricing,
    }
    try {
      addMember(library, agent, role(String(fields.get('role') || '')))
      store.configured(handle, selecting ? setup : undefined)
      if (!selecting) change('Explore')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <section id="integrations" aria-label="Integrations">
      <header className="hub-top">
        <div className="hub-bar">
          <div className="hub-title">
            <IconButton label="Open sidebar" className="reopen" onClick={() => store.toggle('left')}>
              <Menu />
            </IconButton>
            <IconButton
              label={fromSettings ? 'Back to settings' : 'Back to workspace'}
              onClick={store.back}
            >
              <ChevronLeft />
            </IconButton>
            <h1>Integrations</h1>
            <div className="hub-tabs" role="group" aria-label="Integrations">
              {(['Tools', 'Models'] as const).map((part) => (
                <button
                  key={part}
                  disabled={!!pending}
                  aria-pressed={part === store.hub}
                  onClick={() => {
                    setSearch('')
                    store.hub = part
                    store.refresh()
                  }}
                >
                  {part}
                </button>
              ))}
            </div>
          </div>
          <div className="hub-tools">
            <label className="model-search">
              <Search className="icon" size={17} />
              <input
                type="search"
                aria-label={placeholder}
                placeholder={placeholder}
                disabled={!!pending}
                value={search}
                onChange={(e) => {
                  // Searching from a model's page or from Accounts goes to the list of models.
                  if (models && (detail || tab === 'Accounts')) change('Explore')
                  setSearch(e.target.value)
                  page.current?.scrollTo(0, 0)
                }}
              />
            </label>
            {models && tab === 'Explore' && !detail && online.length > 1 && (
              <label className="catalog-source" data-on={!!active}>
                <Layers size={16} className="icon" />
                <select
                  aria-label="Model source"
                  value={active}
                  onChange={(e) => {
                    setSource(e.target.value)
                    setLimit(36)
                    page.current?.scrollTo(0, 0)
                  }}
                >
                  <option value="">All models</option>
                  {online.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} className="icon" />
              </label>
            )}
            {models && tab === 'Explore' && !detail && online.some((a) => accountModels(a.id).some((m) => m.drawing)) && (
              <label className="catalog-source" data-on={!!type}>
                <Shapes size={16} className="icon" />
                <select
                  aria-label="Model type"
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value as typeof type)
                    setLimit(36)
                    page.current?.scrollTo(0, 0)
                  }}
                >
                  <option value="">All types</option>
                  <option>Text</option>
                  <option>Images</option>
                </select>
                <ChevronDown size={15} className="icon" />
              </label>
            )}
          </div>
          {models && (
            <div className="hub-pages" role="group" aria-label="Models">
              {['Explore', 'Accounts'].map((t) => (
                <button
                  key={t}
                  disabled={!!pending}
                  aria-pressed={t === tab}
                  onClick={() => change(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>
      <div ref={page} className="hub-scroll" key={store.hub}>
        <div className="hub-view">{models ? modelPages() : <Tools search={search} />}</div>
      </div>
    </section>
  )
  function keyForm(a: Account, { name, family, plan, keys }: Provider) {
    return (
      <form
        className="key-form"
        onSubmit={(e) => {
          e.preventDefault()
          void authorize(a, familyFilter || family, String(new FormData(e.currentTarget).get('key')).trim())
        }}
      >
        <h2 className="catalog-heading">Connect {name}</h2>
        <ol>
          <li>
            <a href={keys} target="_blank" rel="noreferrer">
              Create a key at {name}
            </a>
            . Set a spending limit there if you can.
          </li>
          <li>Paste it here.</li>
        </ol>
        <div className="connect-form">
          <label>
            {name} API key
            <input
              name="key"
              type="password"
              required
              autoFocus
              autoComplete="off"
              spellCheck={false}
              aria-describedby="key-hint"
            />
          </label>
          <Button type="submit" disabled={!!pending}>
            {pending ? 'Checking…' : 'Connect'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              pending?.abort()
              change('Accounts')
            }}
          >
            Cancel
          </Button>
        </div>
        {problem}
        <p id="key-hint" className="account-hint">
          {name} gets what you send and bills you for it. Your {plan} subscription isn’t used. Tandem
          stores the key encrypted and never shows it again.{' '}
          <a href="/privacy.html#keys" target="_blank" rel="noreferrer">
            Details
          </a>
        </p>
      </form>
    )
  }
  function modelPages() {
    return (
      <>
        {tab === 'Explore' && !detail && (
          <>
            {!!broken.length && <div className="hub-section">{broken.map((agent) => row(agent))}</div>}
            {!!filtered.length && <div className="catalog-grid">{filtered.slice(0, limit).map(card)}</div>}
            {!filtered.length && !others.length && !broken.length && <p className="catalog-empty">No matching models</p>}
            {filtered.length > limit && (
              <Button className="more-models" variant="outline" onClick={() => setLimit(limit + 36)}>
                Show more models
              </Button>
            )}
            {!!others.length && (
              <>
                {!!online.length && <h2 className="catalog-heading">Needs your own account</h2>}
                <div className="catalog-grid">{others.map(card)}</div>
              </>
            )}
          </>
        )}
        {tab === 'Explore' && detail && (
          <div className="hub-section model-detail">
            <Button variant="ghost" onClick={() => browse(active)}>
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
                    'modelId' in detail &&
                      detail.accountId !== builtin.id &&
                      account(detail.accountId)?.name,
                    'pricing' in detail &&
                      (detail.accountId === builtin.id
                        ? 'Uses your included tokens'
                        : detail.writes && rate(detail.pricing)),
                    draws(detail) && 'Makes pictures',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            {matches(detail).map((agent) => row(agent, true))}
            {!('modelId' in detail) ? (
              <div className="model-paths">
                {!holder(detail.family) && (
                  <p>
                    OpenRouter and the model’s provider get what you send, and OpenRouter bills you.{' '}
                    <a href="/privacy.html#openrouter" target="_blank" rel="noreferrer">
                      Details
                    </a>
                  </p>
                )}
                <Button onClick={() => chooseAccount(detail.family)}>
                  <Plug size={16} />
                  {holder(detail.family) ? 'Browse ' + detail.family + ' models' : 'Connect OpenRouter'}
                </Button>
                {!holder(detail.family) &&
                  providers
                    .filter((p) => p.family === detail.family)
                    .map((p) => (
                      <Button key={p.id} variant="outline" onClick={() => typeKey(p, detail.family)}>
                        <KeyRound size={16} />
                        Use your {p.name} API key
                      </Button>
                    ))}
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
                  Your own name for it (optional)
                  <div className="handle-field">
                    <span>@</span>
                    <input name="handle" maxLength={24} placeholder={detail.family} />
                  </div>
                </label>
                <label>
                  Role
                  <span className="select">
                    <select name="role" defaultValue="">
                      <option value="">No role</option>
                      {Object.keys(roles).map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                    <ChevronDown size={16} />
                  </span>
                </label>
                <Button type="submit">{selecting ? 'Save and select' : 'Add model'}</Button>
              </form>
            )}
          </div>
        )}
        {tab === 'Accounts' && (
          <div className="hub-section accounts">
            {own.map((a) => (
              <div className="account-row" key={a.id}>
                <Avatar family={providerOf(a.id)?.family ?? 'OpenRouter'} />
                <div className="team-text">
                  <strong>{a.name}</strong>
                  <small>
                    {connected(a.id) ? 'Connected' : 'Signed out'}
                    {connected(a.id) &&
                      (providerOf(a.id) ? ' · Your API key' : <KeyLimit id={a.id} />)}
                  </small>
                </div>
                {!connected(a.id) && (
                  <Button disabled={!!pending} variant="outline" onClick={() => authorize(a)}>
                    Sign in
                  </Button>
                )}
                <Button
                  disabled={!!store.runs.size || !!pending}
                  variant="ghost"
                  onClick={async () => {
                    try {
                      if (connected(a.id)) {
                        await disconnect(a.id)
                        setError('')
                        setLeft(providerOf(a.id) ?? { name: 'OpenRouter', keys: 'https://openrouter.ai/keys' })
                      } else {
                        if (library.team.some((m) => m.accountId === a.id))
                          return setError('Remove this account’s models in Explore first.')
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
            {left && (
              <p role="status" className="account-hint">
                Disconnected. The key still exists at {left.name} until you{' '}
                <a href={left.keys} target="_blank" rel="noreferrer">
                  delete it there
                </a>
                .
              </p>
            )}
            {typing ? (
              keyForm(typing, providerOf(typing.id)!)
            ) : pending ? (
              <div className="connect-form">
                <span role="status">Waiting for OpenRouter…</span>
                <Button variant="outline" onClick={() => pending.abort()}>
                  Cancel
                </Button>
              </div>
            ) : (
              <>
                <div className="connect-form">
                  <Button variant={own.length ? 'outline' : undefined} onClick={() => connectNew()}>
                    <Plug size={16} />
                    {own.length ? 'Connect another account' : error ? 'Try again' : 'Connect OpenRouter'}
                  </Button>
                </div>
                {problem}
                {!own.length && (
                  <p className="account-hint">
                    OpenRouter and the model’s provider get what you send, and OpenRouter bills you.{' '}
                    <a href="/privacy.html#openrouter" target="_blank" rel="noreferrer">
                      Details
                    </a>
                  </p>
                )}
                <h2 className="catalog-heading">Or use your own API key</h2>
                <p className="account-hint">
                  For people who pay a company for its API. A ChatGPT, Claude or Gemini subscription
                  doesn’t include one: API use is billed separately.
                </p>
                <div className="key-choices">
                  {providers.map((p) => (
                    <Button key={p.id} variant="outline" onClick={() => typeKey(p)}>
                      <Avatar family={p.family} />
                      <span>
                        {p.family}
                        <small>{p.name}</small>
                      </span>
                    </Button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        {tab !== 'Accounts' && problem}
      </>
    )
  }
}
