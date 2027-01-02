import { useState, useEffect, useRef } from 'react'
import { ChevronDown, ChevronLeft, KeyRound, Search, Plug, X, Layers, Menu, Shapes } from 'lucide-react'
import {
  addMember,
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
import { access, accessText, families, familyName, type Family } from '../families.ts'
import { role, roles } from '../workspace.js'
import { connectedModels, profileStatus } from '../library.js'
import type { Store } from '../store.ts'
import { builtin, type Agent, type Account } from '../../core/types.ts'
import { providerOf, providers, type Provider } from '../../core/providers.ts'
import { rate } from '../../core/prompt.ts'
import { Avatar } from './Avatar'
import { Tools } from './Tools'
import { Button, IconButton } from './ui/button'
type Model = Variant & { accountId: string }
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
  const [everything, setEverything] = useState(false)
  // The AI whose page is open, and the exact model of it.
  const [family, setFamily] = useState<string | undefined>(
    setup?.status === 'configure' ? setup.agent.family : undefined,
  )
  const [detail, setDetail] = useState<Model>()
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
  const all: Model[] = connectedModels(online)
  const list = families(all)
  const open = family ? list.find((f) => f.family === family) || { family, provider: '' } : undefined
  const words = search.toLowerCase().trim()
  // Without a search or a filter, the page lists AIs and not their models.
  const narrowed = !!(words || type || active)
  const has = (...names: (string | undefined)[]) => names.some((x) => x?.toLowerCase().includes(words))
  const draws = (m: Model) => !!m.drawing
  const fits = (m: Model) => !type || (type === 'Images' ? draws(m) : m.writes)
  const matches = (m: Model) =>
    library.team.filter((a) => a.accountId === m.accountId && a.modelId === m.modelId)
  const added = (m: Model) => matches(m).some((a) => profileStatus(a) === 'ready')
  // What is added comes first, so it is found without a list of its own.
  const addedFirst = (models: Model[]) => models.sort((a, b) => Number(added(b)) - Number(added(a)))
  const filtered = addedFirst(
    all.filter((m) => (!active || m.accountId === active) && has(m.name, m.family, m.provider, m.modelId) && fits(m)),
  )
  // Added models that no connected account offers now have no card, so they get a row.
  const broken = library.team.filter(
    (a) =>
      profileStatus(a) !== 'ready' &&
      (!active || a.accountId === active) &&
      has(a.handle, a.name, a.family),
  )
  const placeholder = models ? 'Search models' : 'Search tools'
  const page = useRef<HTMLDivElement>(null)
  function change(t: string) {
    setTab(t)
    setFamily(undefined)
    setDetail(undefined)
    setAgain(false)
    setSearch('')
    setType('')
    setLimit(36)
    setSelecting(false)
    setError('')
    setLeft(undefined)
    setTyping(undefined)
    page.current?.scrollTo(0, 0)
  }
  function openFamily(name: string) {
    change('Explore')
    setFamily(name)
    setSelecting(!!setup && setup.agent.family === name)
  }
  /** Back to where the exact model was chosen: its AI, or the results of a search. */
  function closeDetail() {
    setDetail(undefined)
    setAgain(false)
    setError('')
    page.current?.scrollTo(0, 0)
  }
  /** One OpenRouter account has every AI, so one that is signed out is used again. */
  const connectOpenRouter = () =>
    authorize(
      own.find((a) => !providerOf(a.id) && !connected(a.id)) || { id: crypto.randomUUID(), name: accountName(accounts) },
    )
  const connectOwnKey = ({ id, name }: Provider) =>
    authorize(
      own.find((a) => providerOf(a.id)?.id === id) || {
        id: id + '-' + crypto.randomUUID(),
        name: accountName(accounts, name),
      },
    )
  const problem = error && (
    <p className="hub-error" role="alert">
      {error}
    </p>
  )
  /** Opens OpenRouter's sign-in, or asks for the API key of an account that has one. */
  async function authorize(a: Account, key = '') {
    if (pending) return
    const provider = providerOf(a.id)
    setError('')
    setLeft(undefined)
    if (provider && !key) return setTyping(a)
    const controller = new AbortController()
    setPending(controller)
    try {
      await (provider ? connectKey(a.id, key, controller.signal) : connect(a.id, controller.signal))
      setTyping(undefined)
      // Saved before its models load, so a connected account always shows.
      if (!account(a.id)) accounts.push(a)
      store.settings()
      await refreshAccount(a.id, controller.signal)
      if (setup?.agent.accountId === a.id) {
        if (profileStatus(setup.agent) === 'ready') return store.configured(setup.agent.handle, setup)
        openFamily(setup.agent.family)
      }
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
            onClick={() => {
              openFamily(family)
              if (a && status === 'signin') void authorize(a)
            }}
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
        key={m.accountId + ' ' + m.modelId}
        onClick={() => {
          setDetail(m)
          page.current?.scrollTo(0, 0)
        }}
      >
        <Avatar family={m.family} />
        <span className="model-label">{m.name}</span>
        <span className="provider-label">
          {m.accountId === builtin.id ? 'Included' : account(m.accountId)?.name}
        </span>
        {added(m) && <small>Added</small>}
      </button>
    )
  }
  function familyCard(f: Family) {
    const now = access(all, f.family)
    const mine = library.team.filter((a) => a.family === f.family && profileStatus(a) === 'ready').length
    return (
      <button className="model-page" key={f.family} onClick={() => openFamily(f.family)}>
        <Avatar family={f.family} />
        <span className="model-label">{familyName(f)}</span>
        <span className="provider-label">{accessText(now)}</span>
        {!!mine && <small>{mine} added</small>}
      </button>
    )
  }
  function save(fields: FormData) {
    if (!detail) return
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
      if (!selecting) openFamily(detail.family)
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
                  // Searching from an AI's page or from Accounts goes to the results.
                  if (models && (family || detail || tab === 'Accounts')) change('Explore')
                  setSearch(e.target.value)
                  page.current?.scrollTo(0, 0)
                }}
              />
            </label>
            {models && tab === 'Explore' && !family && !detail && online.length > 1 && (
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
            {models && tab === 'Explore' && !family && !detail && online.some((a) => accountModels(a.id).some((m) => m.drawing)) && (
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
  function keyForm(a: Account, { name, plan, keys }: Provider) {
    return (
      <form
        className="key-form"
        onSubmit={(e) => {
          e.preventDefault()
          void authorize(a, String(new FormData(e.currentTarget).get('key')).trim())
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
              setTyping(undefined)
              setError('')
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
  function waiting() {
    return (
      <div className="connect-form">
        <span role="status">Waiting for OpenRouter…</span>
        <Button variant="outline" onClick={() => pending?.abort()}>
          Cancel
        </Button>
      </div>
    )
  }
  function more(count: number) {
    if (count <= limit) return null
    return (
      <Button className="more-models" variant="outline" onClick={() => setLimit(limit + 36)}>
        Show more models
      </Button>
    )
  }
  /** One AI: the models of it that are ready, and the ways to connect it that are left. */
  function familyPage(f: Family) {
    const name = familyName(f)
    const ready = addedFirst(all.filter((m) => m.family === f.family))
    const now = access(all, f.family)
    const company = providers.find((p) => p.family === f.family)
    // Connected accounts that don't have this AI are no way to get it.
    const openRouter = !own.some((a) => connected(a.id) && !providerOf(a.id))
    const key = !!company && !now.key
    return (
      <div className="hub-section model-detail family-page">
        <Button variant="ghost" disabled={!!pending} onClick={() => change('Explore')}>
          <ChevronLeft size={16} />
          All AIs
        </Button>
        <div className="detail-title">
          <Avatar family={f.family} />
          <div>
            <h2>{name}</h2>
            <p>{[f.provider !== name && f.provider, accessText(now)].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        {!!ready.length && <div className="catalog-grid">{ready.slice(0, limit).map(card)}</div>}
        {more(ready.length)}
        {typing ? (
          keyForm(typing, providerOf(typing.id)!)
        ) : pending ? (
          waiting()
        ) : (
          <>
            {(openRouter || key) && (
              <>
                <h3 className="catalog-heading">{ready.length ? 'Get more ' + name + ' models' : 'Connect ' + name}</h3>
                <div className="connect-ways">
                  {openRouter && (
                    <button onClick={connectOpenRouter}>
                      <Plug size={18} />
                      <strong>OpenRouter</strong>
                      {key && <em>Suggested</em>}
                      <span>One account for {name} and most other AIs. Its models can search the web.</span>
                    </button>
                  )}
                  {key && (
                    <button onClick={() => connectOwnKey(company)}>
                      <KeyRound size={18} />
                      <strong>{company.name} API key</strong>
                      <span>Pay {company.name} directly. No web search or pictures in Tandem yet.</span>
                    </button>
                  )}
                </div>
                <p className="account-hint">
                  You pay for what you use.
                  {company && ' A ' + company.plan + ' subscription doesn’t cover it.'}
                  {openRouter && (
                    <>
                      {' '}
                      OpenRouter and the model’s provider get what you send.{' '}
                      <a href="/privacy.html#openrouter" target="_blank" rel="noreferrer">
                        Details
                      </a>
                    </>
                  )}
                </p>
              </>
            )}
            {!ready.length && !openRouter && !key && (
              <p>Your OpenRouter account doesn’t offer {name} right now.</p>
            )}
            {problem}
          </>
        )}
      </div>
    )
  }
  /** Every AI, or the models that fit a search or a filter. */
  function explore() {
    const found = words ? list.filter((f) => has(f.family, f.provider)) : []
    // OpenRouter adds many small makers, so those wait behind a button.
    const first = everything ? list : list.slice(0, offered.length)
    return (
      <>
        {!!broken.length && <div className="hub-section">{broken.map((agent) => row(agent))}</div>}
        {narrowed ? (
          <>
            {!!found.length && <div className="catalog-grid">{found.map(familyCard)}</div>}
            {!!found.length && !!filtered.length && <h2 className="catalog-heading">Models</h2>}
            {!!filtered.length && <div className="catalog-grid">{filtered.slice(0, limit).map(card)}</div>}
            {more(filtered.length)}
            {!found.length && !filtered.length && !broken.length && (
              <p className="catalog-empty">No matching models</p>
            )}
          </>
        ) : (
          <>
            <div className="catalog-grid">{first.map(familyCard)}</div>
            {first.length < list.length && (
              <Button className="more-models" variant="outline" onClick={() => setEverything(true)}>
                Show all {list.length} AIs
              </Button>
            )}
          </>
        )}
      </>
    )
  }
  function modelPages() {
    return (
      <>
        {tab === 'Explore' && !detail && (open ? familyPage(open) : explore())}
        {tab === 'Explore' && detail && (
          <div className="hub-section model-detail">
            <Button variant="ghost" onClick={closeDetail}>
              <ChevronLeft size={16} />
              {open ? familyName(open) : 'Back to results'}
            </Button>
            <div className="detail-title">
              <Avatar family={detail.family} />
              <div>
                <h2>{detail.name}</h2>
                <p>
                  {[
                    detail.provider,
                    detail.accountId !== builtin.id && account(detail.accountId)?.name,
                    detail.accountId === builtin.id
                      ? 'Uses your included tokens'
                      : detail.writes && rate(detail.pricing),
                    draws(detail) && 'Makes pictures',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            {matches(detail).map((agent) => row(agent, true))}
            {matches(detail).length && !selecting && !again ? (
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
              waiting()
            ) : (
              <>
                {!own.length && <p>Nothing connected yet. Choose an AI to see how to connect it.</p>}
                <div className="connect-form">
                  {!own.length && <Button onClick={() => change('Explore')}>Choose an AI</Button>}
                  <Button
                    variant="outline"
                    onClick={() => authorize({ id: crypto.randomUUID(), name: accountName(accounts) })}
                  >
                    <Plug size={16} />
                    {own.some((a) => !providerOf(a.id)) ? 'Connect another OpenRouter account' : 'Connect OpenRouter'}
                  </Button>
                </div>
                {problem}
                <p className="account-hint">
                  OpenRouter and the model’s provider get what you send, and OpenRouter bills you.{' '}
                  <a href="/privacy.html#openrouter" target="_blank" rel="noreferrer">
                    Details
                  </a>
                </p>
              </>
            )}
          </div>
        )}
        {tab === 'Explore' && (detail || !open) && problem}
      </>
    )
  }
}
