import { exportImages, portableMarkdown } from './images.ts'
import { accessToken } from './account.ts'
import { accessOf, isUntouched, newSession, applyDefaults, orderedSessions } from './session.ts'
import {
  builtin,
  type Agent,
  type Session,
  type Turn,
  type Workspace,
  type Version,
  type Preferences,
} from '../core/types.ts'
import { runRound, synthesize, type Step } from '../core/runner.ts'
import { buildPrompt, rate } from '../core/prompt.ts'
import { savedCover } from '../core/images.ts'
import { searchQuery, wantsSources } from '../core/search.ts'
import { readCommand, snapshot, titleFrom } from './workspace.js'
import { lookup } from './search.ts'
import { suggestTitle } from './title.ts'
import { combineTakeaways } from './editor.ts'
import { apply, changes, compare } from '../core/review.ts'
import {
  availableModels,
  selectConfigured,
  reconcileSession,
  attachNamed,
  isReady,
  selectModels,
} from './library.js'
import { member, route, type Range } from './models.ts'
import { accountModels, complete, request, RequestError, supportsImages } from './openrouter.ts'
import { applyShared, createWriter, openWorkspace, sharedPath, type SharedData } from './storage.ts'
import { panelState } from './shortcuts.js'
import { openImporter } from './imports/dialog.js'
import { makeSession } from './imports/session.js'
import { icons } from './icons.js'
export type Setup = { agent: Agent; status: string; mention?: Range & { draft: string } }
export type Modal = 'roles' | 'search' | 'history' | 'help' | 'confirm' | 'mode' | 'importInfo'
export type Confirmation = {
  action: () => void
  kind: 'reply' | 'synthesis'
  attachments?: string[]
  hasPhotos?: boolean
  shortened?: boolean
  rows: { handle: string; account?: string; price: string; size: number }[]
}
type Bootstrap = Awaited<ReturnType<typeof openWorkspace>>
export function download(data: unknown, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], {
      type: typeof data === 'string' ? 'text/markdown' : 'application/json',
    }),
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
// The token refresh that runs while the workspace is open. accessToken() returns '' once the
// sign-in has ended (ADR-0008). A thrown error is a network fault: the next refresh retries.
export const refreshSignIn = (ended: () => void, token = accessToken) =>
  token().then((value) => void (value || ended()), () => {})
const compact = () => matchMedia('(max-width:1080px)').matches
const mobile = () => matchMedia('(max-width:820px)').matches
export class Store {
  db: Workspace
  writer: ReturnType<typeof createWriter>
  listeners = new Set<() => void>()
  private streamListeners = new Set<() => void>()
  version = 0
  getSnapshot = () => this.version
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  // Token paints stay off the workspace snapshot so the rest of the page does not re-render.
  watchStream = (fn: () => void) => {
    this.streamListeners.add(fn)
    return () => {
      this.streamListeners.delete(fn)
    }
  }
  refresh = () => {
    this.version++
    this.listeners.forEach((fn) => fn())
  }
  private paintStream = () => {
    this.streamListeners.forEach((fn) => fn())
  }
  left = !compact()
  right = false
  expanded = false
  hosted: boolean
  page: 'workspace' | 'settings' | 'integrations' | 'accounts' = 'workspace'
  get directory() {
    return this.page !== 'workspace'
  }
  get pageTitle() {
    if (this.page === 'settings') return 'Settings'
    return this.directory ? 'Integrations' : this.session.title
  }
  modal: Modal | null = null
  contextOpen = false
  setup?: Setup
  message?: Turn
  confirmation?: Confirmation
  notice = ''
  error = ''
  timer?: ReturnType<typeof setTimeout>
  activeRole = ''
  picker: string | null = null
  pendingMention?: Setup['mention']
  run?: {
    id: string
    controller: AbortController
    steps: Map<number, Step>
    draft?: string
    agents: Agent[]
    frame?: number
  }
  // Turns already read from the server for each shared session.
  private remote = new Map<string, number>()
  private polling = false
  constructor(boot: Bootstrap) {
    this.db = boot.db
    // Editing a different row can change the database's sort order on reload.
    sessionStorage.setItem('tandem.active', this.db.active)
    this.hosted = boot.hosted
    this.right = !mobile() && this.hasDraft
    this.writer = createWriter(boot.records, (msg) => {
      if (msg !== this.error) {
        this.error = msg
        this.refresh()
      }
    })
    this.writer.name(this.db.name)
    for (const s of this.db.sessions) this.remote.set(s.id, s.messages.length)
    const flush = () => void this.writer.flush()
    addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush()
      else void this.poll()
    })
    addEventListener('beforeunload', (e) => {
      if (this.writer.pending() || this.run) {
        flush()
        e.preventDefault()
        e.returnValue = true
      }
    })
  }
  get session() {
    return this.db.sessions.find((s) => s.id === this.db.active)!
  }
  get history() {
    return orderedSessions(this.db.sessions)
  }
  pin = (s: Session) => {
    s.pinned = !s.pinned
    if (s.guest) {
      const key = s.guest.owner + '/' + s.id
      const pins = new Set(this.db.pins)
      if (s.pinned) pins.add(key)
      else pins.delete(key)
      this.db.pins = [...pins]
      this.writer.settings(this.db)
      this.refresh()
      return
    }
    this.save(s)
  }
  get hasDraft() {
    return this.session.workingDraft !== undefined || this.session.versions.length > 0
  }
  get pool() {
    return availableModels(this.session, this.db.library) as {
      team: Agent[]
      roles: Workspace['library']['roles']
      setup: Setup[]
    }
  }
  get active() {
    return this.run?.id === this.db.active ? this.run : undefined
  }
  save = (s = this.session) => {
    this.writer.session(s)
    this.refresh()
  }
  toast = (text: string) => {
    this.notice = text
    this.refresh()
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.notice = ''
      this.refresh()
    }, 3300)
  }
  show = (modal: Modal | null) => {
    this.picker = null
    this.pendingMention = undefined
    this.modal = modal
    this.refresh()
  }
  settings = () => {
    this.writer.settings(this.db)
    for (const s of this.db.sessions) if (reconcileSession(s, this.db.library)) this.writer.session(s)
    this.refresh()
  }
  preferences = async (changes: Partial<Preferences & { name: string }>) => {
    if (changes.defaults) {
      for (const s of this.db.sessions) if (isUntouched(s)) applyDefaults(s, changes.defaults)
    }
    Object.assign(this.db, changes)
    this.writer.name(this.db.name)
    this.writer.settings(this.db)
    this.refresh()
    await this.writer.flush()
    if (!this.error && this.page === 'settings') this.toast('Settings saved')
  }
  toggle = (panel: string) => {
    const next = panelState(panel, this.left, this.right)
    this.left = next.left
    this.right = next.right
    if (panel !== 'left') this.expanded = false
    if (mobile() && this.left && panel !== 'right') this.right = false
    this.refresh()
  }
  openRoute = () => {
    const route = location.hash.slice(1)
    this.navigate(
      route === 'settings' || route === 'integrations' || route === 'accounts' ? route : 'workspace',
    )
  }
  back = () => this.navigate(this.page === 'accounts' ? 'settings' : 'workspace')
  navigate = (page: Store['page'], setup?: Setup) => {
    this.pendingMention = undefined
    this.setup = setup
    this.page = page
    this.modal = null
    this.picker = null
    if (compact()) this.left = false
    const hash = '#' + page
    if (location.hash !== hash) history.pushState(null, '', hash)
    this.refresh()
  }
  private selectSession(s: Session) {
    const switching = s.id !== this.db.active
    this.db.active = s.id
    sessionStorage.setItem('tandem.active', s.id)
    this.expanded = false
    if (switching || mobile() || isUntouched(s)) this.right = !mobile() && this.hasDraft
  }
  share = async (s: Session, role: 'view' | 'edit', copy = false) => {
    try {
      await this.writer.flush()
      const response = await request('sessions/' + encodeURIComponent(s.id) + '/invite', {
        name: this.db.name,
        role,
      })
      const link = location.origin + '/#join=' + (await response.json()).token
      if (!s.shared) {
        s.shared = true
        this.save(s)
      }
      const access = role === 'view' ? 'view' : 'edit'
      if (!copy) return
      try {
        await navigator.clipboard.writeText(link)
        this.toast('Link copied. Anyone with the link can ' + access + '.')
      } catch {
        this.toast('Link: ' + link)
      }
    } catch (e) {
      this.toast((e as Error).message)
    }
  }
  setAccess = async (s: Session, member: string, role: 'view' | 'edit') => {
    try {
      await request(
        'sessions/' + encodeURIComponent(s.id) + '/members/' + encodeURIComponent(member),
        { role },
        undefined,
        'PUT',
      )
      const person = s.members?.find((item) => item.id === member)
      if (person) person.role = role
      this.refresh()
    } catch (e) {
      this.toast((e as Error).message)
    }
  }
  removeAccess = async (s: Session, member: string) => {
    try {
      await request(
        'sessions/' + encodeURIComponent(s.id) + '/members/' + encodeURIComponent(member),
        undefined,
        undefined,
        'DELETE',
      )
      s.members = s.members?.filter((item) => item.id !== member)
      this.refresh()
    } catch (e) {
      this.toast((e as Error).message)
    }
  }
  stopSharing = async (s: Session) => {
    try {
      await request('sessions/' + encodeURIComponent(s.id) + '/invite', undefined, undefined, 'DELETE')
      s.shared = false
      s.members = []
      this.save(s)
      this.toast('Stopped sharing. The link no longer works.')
    } catch (e) {
      this.toast((e as Error).message)
    }
  }
  // Collaborators' turns arrive by polling the open session while the tab is visible.
  poll = async () => {
    const s = this.session
    if (document.hidden || this.directory || this.polling || !(s.guest || s.shared)) return
    this.polling = true
    try {
      const path = sharedPath(s.guest?.owner || this.db.user, s.id)
      // request() shows sign-in when the server says the sign-in ended (ADR-0008).
      const response = await request(path + '?after=' + (this.remote.get(s.id) ?? 0))
      const data: SharedData = await response.json()
      this.remote.set(s.id, data.total)
      const known = new Set(s.messages.map((m) => m.id))
      const fresh = data.messages.filter((m) => !known.has(m.id))
      if (fresh.length) {
        s.messages.push(...fresh)
        s.updated = Date.now()
        this.writer.seen(s.id, s.messages.length)
      }
      applyShared(s, data, { pending: this.writer.pending(), keepModels: this.writer.modelsPending(s) })
      this.refresh()
    } catch (e) {
      if (e instanceof RequestError && e.status === 404 && s.guest) {
        this.forget(s)
        if (this.db.active === s.id) this.reopen()
        return this.toast(s.guest.name + ' stopped sharing “' + s.title + '”')
      }
      // A missed poll is retried on the next tick.
    } finally {
      this.polling = false
    }
  }
  use = (s: Session) => {
    this.selectSession(s)
    this.navigate('workspace')
    void this.poll()
    requestAnimationFrame(() => document.getElementById('input')?.focus({ preventScroll: true }))
  }
  create = (text = '', mode?: string) => {
    let s = this.db.sessions.find(isUntouched)
    if (!s) {
      s = newSession(this.db.defaults)
      this.db.sessions.unshift(s)
    }
    if (mode) applyDefaults(s, { ...this.db.defaults, mode })
    this.use(s)
    if (text) {
      this.input(text)
      this.send()
    }
  }
  deleteSession = (s: Session) => {
    if (this.run?.id === s.id || !this.db.sessions.includes(s)) return
    if (s.guest)
      void request(sharedPath(s.guest.owner, s.id) + '/member', undefined, undefined, 'DELETE').catch(
        () => {},
      )
    this.forget(s)
    if (!s.guest) this.writer.remove(s.id)
    if (this.db.active !== s.id) return this.refresh()
    this.reopen()
  }
  private forget(s: Session) {
    this.db.sessions = this.db.sessions.filter((item) => item !== s)
  }
  private reopen() {
    if (!this.db.sessions.length) this.db.sessions.push(newSession(this.db.defaults))
    const next = this.history[0] ?? this.db.sessions[0]
    if (!this.directory) return this.use(next)
    this.selectSession(next)
    this.setup = undefined
    this.refresh()
  }
  backup = async () => {
    try {
      const db = structuredClone(this.db)
      for (const s of db.sessions) if (s.images) s.images = await exportImages(s)
      download(
        { format: 'tandem-workspace-v2', exported: new Date().toISOString(), ...db },
        'tandem-workspace.json',
      )
    } catch (e) {
      this.toast((e as Error).message)
    }
  }
  markdown = async (s: Session, intro = '') => {
    const v = s.versions.at(-1)
    try {
      download(await portableMarkdown(s, v, intro), s.title + '.md')
    } catch (e) {
      this.toast((e as Error).message)
    }
  }
  importChat = (preferNew = false) => {
    this.show(null)
    if (compact()) this.left = false
    const active = this.session
    openImporter({
      active,
      available: this.pool.team,
      preferNew,
      icon: (name: string, size = 18) =>
        `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none">${icons[name as keyof typeof icons] || ''}</svg>`,
      commit: (options: {
        target: Session | undefined
        title: string
        rows: unknown[]
        source: object
      }) => {
        if (options.target && this.run?.id === options.target.id)
          throw Error('Wait until this round ends or import to a new session.')
        const session = makeSession(options) as Session
        if (!options.target) applyDefaults(session, this.db.defaults)
        if (options.target) Object.assign(options.target, session)
        else this.db.sessions.unshift(session)
        this.use(options.target || session)
        this.save()
      },
    })
  }
  viewOnly() {
    if (accessOf(this.session) !== 'view') return false
    this.toast('You can view this session. Ask the owner for edit access.')
    return true
  }
  input = (text: string, caret?: number) => {
    const s = this.session
    if (accessOf(s) === 'view') return
    s.input = text
    if (text.includes('@')) {
      try {
        if (attachNamed(s, this.pool, caret)) this.writer.modelsChanged(s)
      } catch (e) {
        this.toast((e as Error).message)
      }
    }
    this.save()
  }
  choose = (handles: string[]) => {
    if (this.viewOnly()) return
    selectModels(this.session, this.pool, handles)
    this.writer.modelsChanged(this.session)
    this.save()
  }
  configured = (handle: string, setup?: Setup) => {
    if (setup) {
      if (this.viewOnly()) return
      selectConfigured(this.session, this.db.library, { handle, mention: setup.mention })
      this.writer.modelsChanged(this.session)
      this.save()
      this.use(this.session)
    }
    this.settings()
    this.toast('@' + handle + (setup ? ' added to this session' : ' added to My models'))
  }
  confirm = (s: Session, agents: Agent[], kind: Confirmation['kind'], action: () => void) => {
    const files = kind === 'reply' ? s.messages.at(-1)?.attachments : undefined
    let shortened = false
    const rows = agents
      .filter((a) => a.accountId && a.accountId !== builtin.id)
      .map((a) => {
        const prompt = buildPrompt(s, a, kind)
        if (files?.some((item) => 'text' in item && !prompt.includes(item.text))) shortened = true
        return {
          handle: a.handle,
          account: this.db.accounts.find((acc) => acc.id === a.accountId)?.name,
          price: rate(
            accountModels(a.accountId!).find((m) => m.modelId === a.modelId)?.pricing || a.pricing,
          ),
          size: prompt.length,
        }
      })
    if (!rows.length) return action()
    this.confirmation = {
      attachments: files?.map((item) => item.name),
      hasPhotos: files?.some((item) => item.kind === 'image'),
      shortened,
      kind,
      rows,
      action: () => {
        this.show(null)
        action()
      },
    }
    this.show('confirm')
  }
  send = () => {
    const s = this.session
    if (this.viewOnly()) return
    if ((!s.input.trim() && !s.attachments?.length) || this.run) return
    this.contextOpen = false
    if (reconcileSession(s, this.db.library)) this.save()
    this.input(s.input)
    // A message without a chosen team goes to the ready models in My models.
    if (!s.team.length && this.pool.team.length) {
      const names = this.pool.team.map((a) => a.handle)
      const first = names.includes(this.db.defaults.lead) ? this.db.defaults.lead : ''
      const ordered = first ? [first, ...names.filter((name) => name !== first)] : names
      if (first) s.lead = first
      selectModels(s, this.pool, ordered.slice(0, 3), { keepDraft: true })
      this.writer.modelsChanged(s)
    }
    const asked = readCommand(s.input.trim(), s.mode)
    if (asked.command && !asked.body && !s.attachments?.length)
      return this.toast('Add a message after /' + asked.mode + '.')
    const result = route({ ...s, setup: this.pool.setup }, asked.command ? asked.body : s.input)
    if (result.unknown.length || !result.keys.length) {
      this.picker = result.unknown[0] || ''
      this.refresh()
      return
    }
    if (!result.prompt && !s.attachments?.length) return this.toast('Add a message after the mention.')
    let agents = result.keys.map((name) => {
      const agent = member(s, name)
      if (!agent) throw new Error('Model unavailable.')
      return agent
    })
    if (s.attachments?.some((item) => item.kind === 'image')) {
      const skipped = agents.filter((a) => !supportsImages(a))
      agents = agents.filter((a) => supportsImages(a))
      if (!agents.length) {
        this.toast(
          skipped.map((a) => '@' + a.handle).join(', ') + ' can’t read photos. Choose a vision model.',
        )
        this.picker = ''
        this.refresh()
        return
      }
      if (skipped.length)
        this.toast(
          skipped.map((a) => '@' + a.handle).join(', ') +
            ' can’t read photos, so they skip this message.',
        )
    }
    const user: Turn = {
      attachments: s.attachments,
      id: crypto.randomUUID(),
      time: Date.now(),
      author: 'You',
      text: s.input.trim(),
      request: result.prompt || 'Review the attached material.',
      replyTo: s.quoteId,
      recipients: agents.map((a) => a.handle),
      ...((s.guest || s.shared) && { by: this.db.name, byId: this.db.user }),
    }
    const view = { ...s, mode: asked.mode, messages: [...s.messages, user], input: '' }
    this.confirm(view, agents, 'reply', () => void this.begin(s, view, user, agents))
  }
  begin = async (s: Session, view: Session, user: Turn, agents: Agent[]) => {
    if (this.run || !agents.every((a) => isReady(a, this.db.library))) return
    const run = (this.run = {
      id: s.id,
      controller: new AbortController(),
      steps: new Map<number, Step>(),
      agents,
      frame: 0,
    })
    const askedFor = user.request || user.text
    const query = searchQuery(askedFor)
    if ((s.web || wantsSources(askedFor)) && query.length > 2) {
      this.toast('Looking up sources…')
      try {
        const sources = await lookup(query, run.controller.signal)
        if (this.run !== run) return
        if (sources.length) {
          user.sources = sources
          this.notice = ''
          clearTimeout(this.timer)
        } else this.toast('No sources matched this message.')
      } catch {
        if (this.run !== run || run.controller.signal.aborted) {
          if (this.run === run) this.finish(run)
          return
        }
        this.toast('Search is unavailable, so this reply has no links.')
      }
    }
    const subject = (user.text ? user.request : user.attachments?.[0]?.name || user.request) || ''
    // The word-trimmed title shows at once. A model title replaces it later, unless the user renamed it.
    let fallback = ''
    if (s.title === 'New session') {
      s.title = titleFrom(subject)
      if (!s.guest) fallback = s.title
    }
    s.messages.push(user)
    s.updated = Date.now()
    s.input = ''
    delete s.attachments
    delete s.quoteId
    this.save(s)
    try {
      await runRound(view, agents, {
        signal: run.controller.signal,
        live: complete,
        person: (user.by || this.db.name).trim().split(/\s+/)[0],
        onStep: (event) => {
          if (run !== this.run) return
          if (event.done) {
            if (run.frame) cancelAnimationFrame(run.frame)
            run.frame = 0
            run.steps.delete(event.index)
            s.messages.push(event.done)
            s.updated = Date.now()
            this.save(s)
            if (fallback && !event.done.error) {
              const expected = fallback
              fallback = ''
              void suggestTitle(event.agent, subject, event.done.text).then((title) => {
                if (!title || s.title !== expected || !this.db.sessions.includes(s)) return
                s.title = title
                this.save(s)
              })
            }
          } else {
            const started = !run.steps.has(event.index)
            run.steps.set(event.index, event)
            // The first piece mounts the live bubble. Later pieces paint only that text.
            if (started) this.refresh()
            if (run.frame) return
            run.frame = requestAnimationFrame(() => {
              run.frame = 0
              if (this.run === run) this.paintStream()
            })
          }
        },
      })
    } finally {
      this.finish(run)
    }
  }
  finish = (run: NonNullable<Store['run']>) => {
    if (this.run !== run) return
    if (run.frame) cancelAnimationFrame(run.frame)
    this.run = undefined
    for (const s of this.db.sessions) if (reconcileSession(s, this.db.library)) this.writer.session(s)
    this.refresh()
  }
  stop = () => {
    const run = this.run
    if (!run) return
    run.controller.abort()
    this.finish(run)
  }
  restore = (version: Version) => {
    const s = this.session
    if (accessOf(s) !== 'owner') return this.toast('Only the owner can restore a version.')
    if (this.active || s.workingDraft !== undefined || s.proposal)
      return this.toast('Finish the open draft before restoring a version.')
    if (version.number === s.versions.at(-1)?.number) return
    snapshot(s, version.text, 'Restored v' + version.number, {
      ...version,
      cover: savedCover(s, version),
    })
    this.save(s)
    this.show(null)
  }
  publish = (s: Session, version: Version) => {
    if (accessOf(s) === 'view') return this.toast('You can view this session. Ask the owner for edit access.')
    s.versions.push(version)
    s.updated = version.time
    this.save(s)
    this.show(null)
  }
  decide = (index: number, accepted: boolean | null) => {
    if (this.viewOnly()) return
    const s = this.session
    const v = s.versions.at(-1)
    if (!s.proposal || !v || accepted === null) return
    const total = changes(compare(v.text, s.proposal.text))
    const decisions = Array.from({ length: total }, (_, i) =>
      i === index ? accepted : (s.decisions?.[i] ?? null),
    )
    s.decisions = decisions
    if (decisions.every((choice) => choice === true || choice === false)) this.closeReview(true)
    else this.save(s)
  }
  decideAll = (accepted: boolean) => {
    if (this.viewOnly()) return
    const s = this.session
    if (!s.proposal) return
    if (!accepted) {
      delete s.proposal
      delete s.decisions
      this.save(s)
      return
    }
    const v = s.versions.at(-1)
    if (!v) return
    s.decisions = Array(changes(compare(v.text, s.proposal.text))).fill(true)
    this.closeReview(true)
  }
  closeReview = (keep: boolean) => {
    const s = this.session,
      { proposal, decisions = [] } = s,
      v = s.versions.at(-1)
    if (!proposal || !v) return
    const hunks = compare(v.text, proposal.text)
    const total = changes(hunks),
      accepted = Array.from({ length: total }, (_, i) => decisions[i] !== false).filter(Boolean).length
    delete s.proposal
    delete s.decisions
    if (!keep || !accepted) return this.save(s)
    this.publish(s, {
      ...proposal,
      text: apply(hunks, decisions),
      time: Date.now(),
      tag: proposal.tag + (accepted < total ? ' · ' + accepted + ' of ' + total + ' changes' : ''),
    })
  }
  discuss = (point: string) => {
    if (this.viewOnly()) return
    this.input('@all Help us settle this open question: ' + point)
    if (mobile()) this.right = false
    this.refresh()
    requestAnimationFrame(() => document.getElementById('input')?.focus())
  }
  compile = () => {
    if (this.viewOnly()) return
    if (this.run || this.session.workingDraft !== undefined || this.session.proposal) return
    if (!combineTakeaways(this.session)) return this.toast('No new takeaways')
    this.save()
  }
  synthesize = (a: Agent) => {
    if (this.viewOnly()) return
    const s = this.session
    if (this.run || s.workingDraft !== undefined || s.proposal || !isReady(a, this.db.library)) return
    this.confirm(s, [a], 'synthesis', () => void this.writeDraft(s, a))
  }
  writeDraft = async (s: Session, a: Agent) => {
    if (this.run || !isReady(a, this.db.library)) return
    const run = (this.run = {
      id: s.id,
      controller: new AbortController(),
      steps: new Map(),
      draft: '',
      agents: [a],
    })
    this.show(null)
    try {
      const v = await synthesize(s, a, complete, run.controller.signal, (text) => {
        run.draft = text
        this.refresh()
      })
      if (run !== this.run || accessOf(s) === 'view') return
      const previous = s.versions.at(-1)
      if (!previous || !changes(compare(previous.text, v.text))) return this.publish(s, v)
      // A rewrite of an existing draft waits for the user to accept or reject each change.
      s.proposal = v
      s.decisions = []
      this.save(s)
    } catch (e) {
      if (!run.controller.signal.aborted) this.toast((e as Error).message)
    } finally {
      this.finish(run)
    }
  }
}
