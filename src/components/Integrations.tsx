import { useState, useEffect, useRef } from 'react'
import { ChevronDown, ChevronLeft, Check, Search, Plug, Copy, X, Layers, Menu } from 'lucide-react'
import { catalogue, offered, memberNames, nextHandle, addMember, removeMember } from '../models.ts'
import {
  accountModels,
  accountName,
  connect,
  connected,
  disconnect,
  keyLimit,
  refreshAccount,
  type Variant,
} from '../openrouter.ts'
import { role, roles, manualPrompt } from '../workspace.js'
import { connectedModels, manualSession, profileStatus } from '../library.js'
import type { Store } from '../store.ts'
import { builtin, type Agent, type Account } from '../../core/types.ts'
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
  const [familyFilter, setFamilyFilter] = useState('')
  const [detail, setDetail] = useState<Model | undefined>(
    setup?.status === 'configure' ? catalogue.find((a) => a.family === setup.agent.family) : undefined,
  )
  const [pending, setPending] = useState<AbortController>(),
    [error, setError] = useState('')
  const [left, setLeft] = useState(false)
  const [selecting, setSelecting] = useState(!!setup)
  // Adding a model that is already in My models, under a second name.
  const [again, setAgain] = useState(false)
  const account = (id?: string) => accounts.find((a) => a.id === id)
  // Empty shows the models of every connected account.
  const active = source && connected(source) ? source : ''
  const choices: Model[] = connectedModels(online.filter((a) => !active || a.id === active))
  const found = (a: Model) =>
    [label(a), a.family, a.provider, 'modelId' in a && a.modelId].some(
      (x) => x && x.toLowerCase().includes(search.toLowerCase().trim()),
    )
  const filtered = choices.filter(found)
  // Which connected account has a model family. The rest need an account of the person's own.
  const holder = (family: string) =>
    online.find((a) => accountModels(a.id).some((m) => m.family === family))
  // Connecting again would not add a family that a connected account does not have.
  const others = own.some((a) => connected(a.id))
    ? []
    : offered.filter((m) => !holder(m.family) && found(m))
  const matches = (m: Model) =>
    library.team.filter(
      (a) =>
        a.family === m.family &&
        ('modelId' in m ? a.accountId === m.accountId && a.modelId === m.modelId : !a.accountId),
    )
  const mine = library.team.filter((a) =>
    [a.handle, a.name, a.family].some((x) => x?.toLowerCase().includes(search.toLowerCase().trim())),
  )
  const placeholder = !models ? 'Search tools' : tab === 'team' ? 'Search my models' : 'Search models'
  const page = useRef<HTMLDivElement>(null)
  function change(t: string) {
    setTab(t)
    setDetail(undefined)
    setAgain(false)
    setFamilyFilter('')
    setSearch('')
    setLimit(36)
    setSelecting(false)
    setError('')
    setLeft(false)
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
  const problem = error && (
    <p className="hub-error" role="alert">
      {error}
    </p>
  )
  async function authorize(a: Account, family = familyFilter) {
    if (pending) return
    const controller = new AbortController()
    setTab('Accounts')
    setPending(controller)
    setError('')
    setLeft(false)
    try {
      await connect(a.id, controller.signal)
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
      addMember(library, agent, role(String(fields.get('role'))))
      store.configured(handle, selecting ? setup : undefined)
      if (!selecting) change('team')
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
              <label className="catalog-source">
                <Layers size={16} className="icon" />
                <select
                  aria-label="Model source"
                  value={active}
                  onChange={(e) => browse(e.target.value)}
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
            {models && (
              <div className="hub-filter" role="group" aria-label="Models">
                {['Explore', 'team', 'Accounts'].map((t) => (
                  <button
                    key={t}
                    disabled={!!pending}
                    aria-pressed={t === tab}
                    onClick={() => change(t)}
                  >
                    {t === 'team' ? (
                      <>
                        My models {library.team.length > 0 && <span>{memberNames(library).length}</span>}
                      </>
                    ) : (
                      t
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>
      <div ref={page} className="hub-scroll" key={store.hub}>
        <div className="hub-view">{models ? modelPages() : <Tools search={search} />}</div>
      </div>
    </section>
  )
  function modelPages() {
    return (
      <>
        {tab === 'Explore' && !detail && (
          <>
            <div className="catalog-grid">{filtered.slice(0, limit).map(card)}</div>
            {!filtered.length && !others.length && <p className="catalog-empty">No matching models</p>}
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
                {!holder(detail.family) && (
                  <p>
                    {detail.family} runs on your own OpenRouter account. Your messages, shared context
                    and files go to OpenRouter and the model’s provider, and OpenRouter bills you.
                  </p>
                )}
                <Button onClick={() => chooseAccount(detail.family)}>
                  <Plug size={16} />
                  {holder(detail.family) ? 'Browse ' + detail.family + ' models' : 'Connect OpenRouter'}
                </Button>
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
                      defaultValue={nextHandle(library, detail.family)}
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
            {mine.map((agent) => row(agent))}
            {!mine.length && !!search && <p className="catalog-empty">No matching models</p>}
            <Button variant="ghost" className="add-another accent" onClick={() => change('Explore')}>
              Add models
            </Button>
          </div>
        )}
        {tab === 'Accounts' && (
          <div className="hub-section accounts">
            {own.map((a) => (
              <div className="account-row" key={a.id}>
                <Avatar family="OpenRouter" />
                <div className="team-text">
                  <strong>{a.name}</strong>
                  <small>
                    {connected(a.id) ? 'Connected' : 'Signed out'}
                    {connected(a.id) && <KeyLimit id={a.id} />}
                  </small>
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
                      if (connected(a.id)) {
                        await disconnect(a.id)
                        setError('')
                        setLeft(true)
                      } else {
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
            {left && (
              <p role="status" className="account-hint">
                Disconnected. The key still exists on OpenRouter until you{' '}
                <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
                  delete it there
                </a>
                .
              </p>
            )}
            {pending ? (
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
                <p className="account-hint">
                  Use Claude, Gemini, Grok and more with your own OpenRouter account. Your messages,
                  shared context and files go to OpenRouter and the model’s provider, and OpenRouter
                  bills you. We suggest a $10 limit, which you can change there before you approve.
                </p>
                <p className="account-hint">
                  Titles, comparisons and summaries of these chats use your included tokens while you
                  have some left, so those parts also go to Tandem’s included models. A web search costs
                  about $0.007, and OpenRouter sends its search text to Exa.
                </p>
              </>
            )}
          </div>
        )}
        {tab !== 'Accounts' && problem}
      </>
    )
  }
}
