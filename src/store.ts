import { readFile } from './documents.ts'
import { exportImages, keepPicture, pngPictures, portable, portableMarkdown } from './images.ts'
import {
  allPictures,
  describePictures,
  fitShape,
  lastPictures,
  mostPictures,
  pictureName,
  readPlacing,
  readWish,
  type Placing,
  type Plan,
  type Wish,
} from './pictures.ts'
import { accessToken } from './account.ts'
import {
  accessOf,
  isStarting,
  isUntouched,
  newSession,
  applyDefaults,
  orderedSessions,
  fileRecord,
  preferences,
} from './session.ts'
import {
  type Agent,
  type Role,
  type Session,
  type Turn,
  type Workspace,
  type Version,
  type Preferences,
  type Settings,
  builtin,
} from '../core/types.ts'
import { current, latestRound } from '../core/turns.ts'
import { files as filesIn, readLinks, withFiles } from './live-files.ts'
import { runRound, synthesize, type Runner, type Step } from '../core/runner.ts'
import { imageInputs, key as newKey } from '../core/attachments.ts'
import { buildPrompt } from '../core/prompt.ts'
import { imageLine, imageSource, placeImages, pruneImages, savedCover } from '../core/images.ts'
import {
  canDelete,
  nextVersion,
  forgetFile,
  withoutFile,
  withoutCopies,
  withoutVersions,
  type Saved,
} from '../core/files.ts'
import { readCommand, snapshot, titleFrom } from './workspace.js'
import { suggestTitle } from './title.ts'
import { comparable, compareReplies } from './compare.ts'
import { maySynthesize, onlySynthesis, readFiling, readKind, readMessage, readRoles, type Reading } from './addressed.ts'
import { summarise, unsummarised } from './summary.ts'
import { combineTakeaways, commitDraft, discardDraft } from './editor.ts'
import { apply, changes, compare } from '../core/review.ts'
import {
  availableModels,
  selectConfigured,
  keepModel,
  prepareWorkspace,
  reconcileSession,
  attachNamed,
  isReady,
  selectModels,
  sessionNames,
  starterTeam,
} from './library.js'
import {
  isModelName,
  arrange,
  hasRole,
  labelOf,
  labels,
  member,
  memberNames,
  needsReading,
  nextHandle,
  relabel,
  route,
  type Range,
} from './models.ts'
import {
  accountModels,
  complete,
  connected,
  drawingOf,
  drawsOnly,
  holdLockKey,
  makePicture,
  missingLinks,
  readsUpTo,
  refreshAccount,
  request,
  RequestError,
  supportsImages,
} from './openrouter.ts'
import {
  applyShared,
  createWriter,
  openLocked,
  openWorkspace,
  sessionsFrom,
  settingsOf,
  sharedPath,
  type LockState,
  type RecordData,
  type SharedData,
} from './storage.ts'
import { panelState } from './shortcuts.js'
import type { Idea } from './idea.ts'
import { chatTurns } from './imports/chat.ts'
export type ConnectedModel = ReturnType<typeof accountModels>[number] & { accountId: string }
export type Setup = { agent: Agent; status: string; mention?: Range & { draft: string } }
export type Modal = 'search' | 'history' | 'help' | 'mode' | 'importInfo' | 'lock' | 'leave'
type Bootstrap = Awaited<ReturnType<typeof openWorkspace>>
export function download(data: unknown, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    data instanceof Blob
      ? data
      : new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], {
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
  token().then(
    (value) => void (value || ended()),
    () => {},
  )
const compact = () => matchMedia('(max-width:1080px)').matches
const mobile = () => matchMedia('(max-width:820px)').matches
// Whether this browser's side panel was left closed. A narrow window always starts without it.
const panelKey = 'tandem.panel'
export function panelStart() {
  try {
    return !compact() && localStorage.getItem(panelKey) !== 'closed'
  } catch {
    return !compact()
  }
}
type Run = {
  id: string
  controller: AbortController
  steps: Map<number, Step>
  draft?: string
  agents: Agent[]
  frame?: number
  // The reply being tried again.
  redo?: string
  // The linked repository or page being read before the first reply.
  reading?: string
}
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
  left = panelStart()
  right = false
  expanded = false
  // Which greeting an empty session shows. Random on load, then the next one each time a session opens.
  hello = Math.floor(Math.random() * 1000)
  hosted: boolean
  page: 'workspace' | 'settings' | 'integrations' | 'accounts' | 'files' = 'workspace'
  get directory() {
    return this.page !== 'workspace'
  }
  get pageTitle() {
    if (this.page === 'settings') return 'Settings'
    if (this.page === 'files') return 'Files'
    // The browser keeps page titles in its history.
    return this.directory ? 'Integrations' : this.temporary ? 'Temporary session' : this.session.title
  }
  modal: Modal | null = null
  contextOpen = false
  setup?: Setup
  // The half of Integrations on screen. Models first, until accounts can be linked in Tools.
  hub: 'Tools' | 'Models' = 'Tools'
  message?: Turn
  notice = ''
  error = ''
  timer?: ReturnType<typeof setTimeout>
  activeRole = ''
  picker: string | null = null
  pendingMention?: Setup['mention']
  // One for each session that is getting replies or having its synthesis written.
  runs = new Map<string, Run>()
  // Turns already read from the server for each shared session.
  private remote = new Map<string, number>()
  private polling = false
  // Locked sessions are here only while they are open. `count` includes the ones still held back.
  lock: LockState
  unlocked = new Set<string>()
  lockOpen = false
  // The session waiting for the first PIN.
  locking?: Session
  private away?: ReturnType<typeof setTimeout>
  /** The session on screen when it is one that is never saved (ADR-0060). It is in no list, and `save`
   * skips it. It ends when another session opens. */
  temporary?: Session
  // What to open once the person agrees to lose the temporary session.
  leaving?: () => void
  constructor(boot: Bootstrap) {
    this.db = boot.db
    // Editing a different row can change the database's sort order on reload.
    sessionStorage.setItem('tandem.active', this.db.active)
    this.hosted = boot.hosted
    this.lock = boot.locked
    this.writer = createWriter(boot.records, (msg) => {
      if (msg !== this.error) {
        this.error = msg
        this.refresh()
      }
    }, {
      find: (id) =>
        id === 'settings' ? settingsOf(this.db) : [...this.db.sessions, ...this.db.files].find((s) => s.id === id),
      settings: this.changedElsewhere,
      added: this.addedElsewhere,
      removed: this.removedElsewhere,
      changed: this.refresh,
    })
    this.writer.opening('settings', settingsOf(this.db))
    for (const s of [...this.db.sessions, ...this.db.files]) this.writer.opening(s.id, s)
    this.writer.name(this.db.name)
    for (const s of this.db.sessions) this.remote.set(s.id, s.messages.length)
    const flush = () => void this.writer.flush()
    addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => {
      clearTimeout(this.away)
      if (document.hidden) {
        flush()
        this.lockLater()
      } else {
        void this.poll()
        void this.catchUp()
      }
    })
    addEventListener('beforeunload', (e) => {
      if (this.writer.pending() || this.runs.size || this.losing) {
        flush()
        e.preventDefault()
        e.returnValue = true
      }
    })
  }
  get session() {
    if (this.temporary) return this.temporary
    return this.db.sessions.find((s) => s.id === this.db.active)!
  }
  get history() {
    return orderedSessions(this.openSessions)
  }
  /** Every session except the locked ones, for lists and searches that must not show them. */
  get openSessions() {
    return this.db.sessions.filter((s) => !this.unlocked.has(s.id))
  }
  get lockedSessions() {
    return orderedSessions(this.db.sessions.filter((s) => this.unlocked.has(s.id)))
  }
  setPin = async (pin: string, email?: string, password?: string) => {
    await request('lock/pin', { pin, email, password })
    this.lock.pin = true
  }
  lockSession = async (s: Session) => {
    if (this.runs.has(s.id)) return this.toast('Wait for the reply to finish, then lock this session.')
    if (!this.lock.pin) {
      this.locking = s
      return this.show('lock')
    }
    // The session leaves this tab, so what was in the message box before an edit is saved with it.
    if (!this.lockOpen && s === this.session) this.cancelEdit()
    try {
      await this.writer.flush()
      if (this.writer.pending()) return
      await request('lock/sessions/' + encodeURIComponent(s.id), undefined, undefined, 'PUT')
    } catch (e) {
      return this.toast((e as Error).message)
    }
    this.lock.count++
    if (this.lockOpen) this.unlocked.add(s.id)
    else {
      this.forget(s)
      if (this.db.active === s.id) this.reopen()
    }
    this.toast('Session locked')
  }
  removeLock = async (s: Session) => {
    try {
      await request('lock/sessions/' + encodeURIComponent(s.id), undefined, undefined, 'DELETE')
    } catch (e) {
      return this.toast((e as Error).message)
    }
    this.unlocked.delete(s.id)
    this.lock.count--
    if (!this.lock.count) await this.closeLocked()
    this.toast('Lock removed')
  }
  openLocked = async (pin: string) => {
    const { key, records, sessions } = await openLocked(pin, this.db.library)
    holdLockKey(key)
    this.writer.opened(records)
    for (const s of sessions) this.writer.opening(s.id, s)
    for (const s of sessions) this.unlocked.add(s.id)
    this.db.sessions = [...this.db.sessions.filter((s) => !this.unlocked.has(s.id)), ...sessions]
    this.lock.count = sessions.length
    this.lockOpen = true
    this.refresh()
  }
  /** Takes locked sessions out of this tab again. Waits for a reply or a save that is still going. */
  closeLocked = async () => {
    if (!this.lockOpen) return
    if ([...this.runs.keys()].some((id) => this.unlocked.has(id))) return this.toast('Wait for the reply to finish.')
    if (this.unlocked.has(this.db.active)) this.cancelEdit()
    await this.writer.flush()
    if (this.writer.pending()) return
    const active = this.unlocked.has(this.db.active)
    this.db.sessions = this.openSessions
    this.unlocked.clear()
    this.lockOpen = false
    holdLockKey('')
    if (active) this.reopen()
    else this.refresh()
  }
  // A minute after someone leaves this tab. Tries again while a reply or a save is going.
  private lockLater(wait = 60_000) {
    if (!this.lockOpen || !document.hidden) return
    this.away = setTimeout(() => void this.closeLocked().then(() => this.lockLater(5000)), wait)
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
  // A new session is on screen, so the sidebar marks "New session".
  get starting() {
    return !this.directory && !this.temporary && isStarting(this.session)
  }
  get pool() {
    const pool = availableModels(this.session, this.db.library) as {
      team: Agent[]
      roles: Workspace['library']['roles']
      setup: Setup[]
      labels: Map<string, string>
      start?: string[]
    }
    // A temporary session starts with GPT-OSS and not with the models chosen last (#302).
    if (this.temporary)
      pool.start = pool.team
        .filter((a) => a.accountId === builtin.id && a.modelId === starterTeam[0].modelId)
        .map((a) => a.handle)
    return pool
  }
  /** The session as its first message will find it: before any model is chosen, with the ones that
   * message goes to. They join when it is sent, or when one gets a role. */
  get upcoming(): Session {
    if (this.session.team.length) return this.session
    const next = { ...this.session }
    this.join(next)
    return next
  }
  private join(s: Session) {
    if (s.team.length || !this.pool.team.length) return false
    selectModels(s, this.pool, sessionNames(s, this.pool), { keepDraft: true })
    // The models come from the last session. What they did there does not.
    for (const handle of Object.keys(s.roles)) s.roles[handle] = { name: '', task: '' }
    return true
  }
  /** What is running in the session on screen. Others can be running too. */
  get run() {
    return this.runs.get(this.session.id)
  }
  private start(s: Session, agents: Agent[], more: Partial<Run> = {}) {
    const run: Run = { id: s.id, controller: new AbortController(), steps: new Map(), agents, ...more }
    this.runs.set(s.id, run)
    return run
  }
  private changed() {
    return new Promise<void>((done) => {
      const off = this.subscribe(() => (off(), done()))
    })
  }
  /** False once it was stopped or is over. */
  private going(run: Run) {
    return this.runs.get(run.id) === run
  }
  /** Records where a reply's text for Notion went, or that it was cancelled. */
  file(id: string, url: string) {
    const s = this.session
    // ponytail: kept with the owner's session. A guest's choice lasts until they reload.
    s.filed = { ...s.filed, [id]: url }
    this.save(s)
  }
  /** Saves only a session that is in the list. One that was deleted, or left when it was temporary, can still
   * get here late, and would be stored again (#321). */
  save = (s = this.session) => {
    if (this.db.sessions.includes(s)) this.writer.session(s)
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
    if (modal === 'help' && !this.db.helpSeen) {
      this.db.helpSeen = true
      this.writer.settings(this.db)
    }
    this.picker = null
    this.pendingMention = undefined
    if (modal !== 'leave') this.leaving = undefined
    this.modal = modal
    this.refresh()
  }
  // Accounts connected on another device, whose models are still loading here.
  private arriving = new Map<string, Promise<void>>()
  /** Takes out models that can't be used, but not before it is known which those are (#328). */
  private checkModels(s: Session) {
    return !s.team.some((a) => this.arriving.has(a.accountId!)) && reconcileSession(s, this.db.library)
  }
  // Models that were removed or changed also leave the sessions they are in.
  private reconcile() {
    for (const s of this.db.sessions) if (this.checkModels(s)) this.writer.session(s)
    if (this.temporary) this.checkModels(this.temporary)
  }
  // False once a session was deleted, or left when it was temporary.
  private holds(s: Session) {
    return s === this.temporary || this.db.sessions.includes(s)
  }
  settings = () => {
    this.writer.settings(this.db)
    this.reconcile()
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
  /** New sessions begin with the models chosen last. Someone else's session changes nothing here. */
  private remember(s: Session) {
    const start = memberNames(s)
    if (s.guest || s === this.temporary || start.join() === (this.db.library.start || []).join()) return
    this.db.library.start = start
    this.writer.settings(this.db)
  }
  setRole = (s: Session, handle: string, role: Role) => {
    this.join(s)
    const old = s.roles[handle]
    const { name, task } = role
    // A role that changed has to be read again.
    const step = old?.name === name && old.task === task ? old.step : undefined
    s.roles = {
      ...s.roles,
      [handle]: { name, task, ...(step && { step }), ...(old?.chosen && { chosen: true }) },
    }
    this.writer.modelsChanged(s)
    this.save(s)
  }
  /** The person's own order. It stays until they change it. */
  move = (s: Session, handles: string[]) => {
    if (this.viewOnly()) return
    this.join(s)
    arrange(s, handles)
    s.roles = Object.fromEntries(
      memberNames(s).map((name) => [name, { ...(s.roles[name] || { name: '', task: '' }), chosen: true }]),
    )
    this.writer.modelsChanged(s)
    this.remember(s)
    this.save(s)
  }
  /** Reads what the roles do, and puts the models in an order that suits them unless the person set one. */
  placeRoles = async (s: Session) => {
    if (!needsReading(s) || accessOf(s) === 'view') return
    const now = () =>
      JSON.stringify(s.team.map(({ handle: h }) => [h, s.roles[h]?.name, s.roles[h]?.task]).sort())
    const before = now()
    const names = memberNames(s)
    const read = await readRoles(names.map((name) => s.roles[name]), s.team[0])
    // A role can change, or a model leave, while they are read.
    if (!read || before !== now()) return
    s.roles = Object.fromEntries(
      names.map((name, i) => [name, { ...s.roles[name], ...(hasRole(s.roles[name]) && { step: read.steps[i] }) }]),
    )
    if (!names.some((name) => s.roles[name].chosen)) arrange(s, read.order.map((i) => names[i]))
    this.writer.modelsChanged(s)
    this.save(s)
  }
  /** Shared context takes the synthesis panel's place. `role` opens one model's role in it. */
  showContext = (open: boolean, role = '') => {
    this.contextOpen = open
    this.activeRole = role
    this.modal = null
    this.refresh()
  }
  toggle = (panel: string) => {
    // Shared context is in the same panel, so it closes with it.
    if (panel === 'right' && this.contextOpen) {
      this.contextOpen = this.right = false
      return this.refresh()
    }
    const next = panelState(panel, this.left, this.right)
    this.left = next.left
    this.right = next.right
    if (!compact())
      try {
        localStorage.setItem(panelKey, this.left ? 'open' : 'closed')
      } catch {}
    if (panel !== 'left') this.expanded = false
    if (mobile() && this.left && panel !== 'right') this.right = false
    this.refresh()
  }
  openRoute = () => {
    const route = location.hash.slice(1)
    this.navigate(
      route === 'settings' || route === 'integrations' || route === 'accounts' || route === 'files'
        ? route
        : 'workspace',
    )
  }
  back = () => this.navigate(this.page === 'accounts' ? 'settings' : 'workspace')
  navigate = (page: Store['page'], setup?: Setup, hub?: Store['hub']) => {
    this.pendingMention = undefined
    this.setup = setup
    this.page = page
    // Tools come first, unless something asks for the models.
    this.hub = hub || (setup || page === 'accounts' ? 'Models' : 'Tools')
    this.modal = null
    this.picker = null
    if (compact()) this.left = false
    const hash = '#' + page
    if (location.hash !== hash) history.pushState(null, '', hash)
    this.refresh()
  }
  private selectSession(s: Session) {
    if (s.id !== this.db.active) this.cancelEdit()
    this.hello++
    const switching = s.id !== this.db.active
    if (this.temporary && s !== this.temporary) {
      this.stopIn(this.temporary)
      this.temporary = undefined
    }
    this.db.active = s.id
    sessionStorage.setItem('tandem.active', s.id)
    this.expanded = false
    // Synthesis opens only when someone asks for it.
    if (switching || mobile() || isUntouched(s)) this.right = this.contextOpen = false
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
      const lowered = person?.role === 'edit' && role === 'view'
      if (person) person.role = role
      if (lowered) this.toast(person.name + ' can now only view. Copy the new link to invite others.')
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
      this.toast('Removed. The old link no longer works. Copy the new one to invite others.')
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
  /** When this tab comes back to the front: what was changed in another tab or on another device. */
  private catchUp = async () => {
    if (this.runs.size) return
    await this.writer.check()
    this.refresh()
  }
  private changedElsewhere = (value: Settings) => {
    const accounts = (value.accounts || []).filter((a) => a.id !== builtin.id)
    Object.assign(this.db, preferences(value), {
      library: value.library || this.db.library,
      accounts: [builtin, ...accounts],
      name: value.name || this.db.name,
    })
    for (const { id } of accounts)
      if (!connected(id) && !this.arriving.has(id)) {
        const list = refreshAccount(id, AbortSignal.timeout(20000))
        this.arriving.set(id, list.catch(() => {}).then(() => {
          this.arriving.delete(id)
          this.refresh()
        }))
      }
  }
  private addedElsewhere = (record: RecordData) => {
    if (record.id === 'settings') return
    const [s] = sessionsFrom([record])
    // Its account can be new too. Sending checks the models.
    prepareWorkspace({ sessions: [s], library: this.db.library, accounts: [] }, false)
    ;(s.library ? this.db.files : this.db.sessions).push(s)
    this.remote.set(s.id, s.messages.length)
    this.writer.opening(s.id, s)
  }
  private removedElsewhere = (id: string, locked = false) => {
    this.db.files = this.db.files.filter((f) => f.id !== id)
    const s = this.db.sessions.find((item) => item.id === id)
    if (!s) return
    this.forget(s)
    if (this.db.active === id) this.reopen()
    if (locked) {
      this.lock.pin = true
      this.lock.count++
    }
    this.toast('“' + s.title + '” was ' + (locked ? 'locked' : 'deleted') + ' in another tab or on another device.')
  }
  // Collaborators' turns arrive by polling the open session while the tab is visible.
  poll = async () => {
    const s = this.session
    if (document.hidden || this.directory || this.polling || !(s.guest || s.shared)) return
    this.polling = true
    try {
      const path = sharedPath(s.guest?.owner || this.db.user, s.id)
      // Saved or not when this is read: an answer from before the save can arrive after it.
      const pending = this.writer.pending()
      // request() shows sign-in when the server says the sign-in ended (ADR-0008).
      const response = await request(path + '?after=' + (this.remote.get(s.id) ?? 0))
      const data: SharedData = await response.json()
      this.remote.set(s.id, data.total)
      if (this.writer.received(s, data.messages)) s.updated = Date.now()
      applyShared(s, data, { pending: pending || this.writer.pending(), keepModels: this.writer.modelsPending(s) })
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
  // Leaving now would lose something that was written in a temporary session.
  private get losing() {
    const s = this.temporary
    return !!s && (!isStarting(s) || !!s.input.trim() || !!s.attachments?.length)
  }
  /** Asks before a temporary session with something in it is lost. */
  private asks(next: () => void) {
    if (!this.losing) return false
    this.show('leave')
    this.leaving = next
    return true
  }
  /**
   * Turns the empty session on screen into one that is never saved, or back. What is typed comes along.
   * Any other session stays as it is, and a new one opens.
   */
  toggleTemporary = async () => {
    if (!this.temporary && !isStarting(this.session)) this.create()
    const s = this.session
    if (s.guest || this.run || !isStarting(s)) return
    const on = !this.temporary
    try {
      // An attached photo can already be on the server, under the session it leaves.
      const images = s.images && (await exportImages(s))
      if (s !== this.session || !isStarting(s)) return
      const { input, attachments, quoteId, context } = s
      const next = { ...newSession(this.db.defaults), input, attachments, images, quoteId, context }
      if (on) {
        if (!isUntouched(s)) {
          next.mode = s.mode
          this.forget(s)
          this.writer.remove(s.id)
        }
        this.selectSession(next)
        this.temporary = next
      } else {
        // Models chosen in a temporary session stay behind.
        this.db.sessions = this.db.sessions.filter((item) => !isUntouched(item))
        this.db.sessions.unshift(next)
        this.selectSession(next)
        if (!isUntouched(next)) this.save(next)
      }
    } catch (e) {
      return this.toast((e as Error).message)
    }
    this.refresh()
    requestAnimationFrame(() => document.getElementById('input')?.focus({ preventScroll: true }))
  }
  /** Makes the temporary session a normal one, from its first message on. */
  keep = () => {
    const s = this.temporary
    if (!s) return
    this.temporary = undefined
    this.db.sessions.unshift(s)
    this.save(s)
    this.toast('Session saved')
  }
  use = (s: Session, sure = false) => {
    if (s !== this.session && !sure && this.asks(() => this.use(s, true))) return
    this.selectSession(s)
    this.navigate('workspace')
    void this.poll()
    requestAnimationFrame(() => document.getElementById('input')?.focus({ preventScroll: true }))
  }
  openSynthesis = (s: Session) => {
    this.use(s)
    // A temporary session is still open, and the person is asked first.
    if (s !== this.session) return
    this.contextOpen = false
    if (this.right) this.refresh()
    else this.toggle('right')
  }
  /** The empty session. There is only one. */
  private blank() {
    let s = this.db.sessions.find(isUntouched)
    if (!s) {
      s = newSession(this.db.defaults)
      this.db.sessions.unshift(s)
    }
    // Models ticked in it long ago give way to the ones chosen last.
    else if (s.id !== this.db.active && !Object.values(s.roles).some(hasRole))
      selectModels(s, { team: [], roles: {} }, [])
    return s
  }
  create = (text = '', mode?: string, idea: Partial<Idea> = {}, sure = false) => {
    if (!sure && this.asks(() => this.create(text, mode, idea, true))) return
    const { handles = [], attachments, images } = idea
    const s = this.blank()
    if (mode) applyDefaults(s, { ...this.db.defaults, mode })
    this.use(s, true)
    const ready = handles.filter((name) => member(this.pool, name))
    if (ready.length) this.choose(ready)
    if (attachments?.length) Object.assign(s, { attachments, images })
    if (text || attachments?.length) {
      this.input(text)
      this.send()
    }
  }
  deleteSession = (s: Session) => {
    if (this.runs.has(s.id) || !this.holds(s)) return
    if (s === this.temporary) return this.create('', undefined, {}, true)
    if (s.guest)
      void request(sharedPath(s.guest.owner, s.id) + '/member', undefined, undefined, 'DELETE').catch(
        () => {},
      )
    this.forget(s)
    if (!s.guest) this.writer.remove(s.id)
    if (this.unlocked.delete(s.id)) this.lock.count--
    if (this.db.active !== s.id) return this.refresh()
    this.reopen()
  }
  private forget(s: Session) {
    this.db.sessions = this.db.sessions.filter((item) => item !== s)
  }
  // The session on screen is gone. Another chat that nobody asked for could get the next message (#304).
  private reopen() {
    const next = this.blank()
    if (!this.directory) return this.use(next)
    this.selectSession(next)
    this.setup = undefined
    this.refresh()
  }
  backup = async () => {
    try {
      const db = structuredClone(this.db)
      for (const s of [...db.sessions, ...db.files]) if (s.images) s.images = await exportImages(s)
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
  word = async (s: Session) => {
    const v = s.versions.at(-1)
    if (!v) return
    try {
      // Loaded only when someone downloads a Word document.
      const [{ wordFile }, { cover, pictures }] = await Promise.all([
        import('./word.ts'),
        pngPictures(s, v),
      ])
      const ai = s.versions.some((version) => version.tag.startsWith('Synthesis'))
      download(await wordFile(v.text, { title: s.title, cover, pictures, ai }), s.title + '.docx')
    } catch (e) {
      this.toast((e as Error).message)
    }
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
        if (attachNamed(s, this.pool, caret)) {
          this.writer.modelsChanged(s)
          this.remember(s)
          void this.placeRoles(s)
        }
      } catch (e) {
        this.toast((e as Error).message)
      }
    }
    this.save()
  }
  choose = (handles: string[]) => {
    const s = this.session
    if (this.viewOnly()) return
    if (handles.length) this.join(s)
    selectModels(s, this.pool, handles)
    this.writer.modelsChanged(s)
    this.remember(s)
    this.save()
    void this.placeRoles(s)
  }
  /** Chosen in the model picker: saved to the person's models and added to this session in one step. */
  addModel = (model: ConnectedModel) => {
    if (this.viewOnly()) return
    const names = sessionNames(this.session, this.pool)
    const handle = keepModel(this.db.library, this.session, model)
    this.settings()
    this.choose([...names, handle])
  }
  /** A model the person already has, for what nobody in the session can do (#309). It gives one reply, and
   * their selection stays as it is. Their own models come first, then the included ones. */
  standIn = (can: (agent: Agent) => boolean): Agent | undefined => {
    const known = { team: [...this.db.library.team, ...this.session.team], roles: {} }
    const included = accountModels(builtin.id).map(({ family, modelId, name }) => ({
      handle: nextHandle(known, family),
      family,
      modelId,
      name,
      accountId: builtin.id,
    }))
    // The server refuses a guest's replies under other names (ADR-0068), and they would be lost.
    const kept = (a: Agent) => !this.session.guest || isModelName(a.handle)
    return [...this.pool.team, ...included].find((a) => kept(a) && can(a))
  }
  /** Who wrote a reply, also when that model stood in or has left the session since. */
  private writerOf = (s: Session, { author, originalModel }: Turn) =>
    member(s, author) || this.standIn((a) => a.handle === author && a.name === originalModel)
  configured = (handle: string, setup?: Setup) => {
    if (setup) {
      if (this.viewOnly()) return
      selectConfigured(this.session, this.db.library, { handle, mention: setup.mention })
      this.writer.modelsChanged(this.session)
      this.remember(this.session)
      this.save()
      this.use(this.session)
    }
    this.settings()
    this.toast(labelOf(this.pool, handle) + (setup ? ' added to this session' : ' added'))
  }
  send = () => {
    const s = this.session
    if (this.viewOnly()) return
    // A model whose account was just connected on another device answers as soon as it can.
    const loading = s.team.map((agent) => this.arriving.get(agent.accountId!)).find(Boolean)
    if (loading) return void loading.then(() => s === this.session && this.send())
    if ((!s.input.trim() && !filesIn(s.attachments).length) || this.run) return
    if (this.checkModels(s)) this.save()
    this.input(s.input)
    if (this.join(s)) this.writer.modelsChanged(s)
    const asked = readCommand(s.input.trim(), s.mode)
    if (asked.command && !asked.body && !filesIn(s.attachments).length)
      return this.toast('Add a message after /' + asked.mode + '.')
    const shown = (list: Agent[]) => list.map((a) => labelOf(s, a.handle)).join(', ')
    const result = route({ ...s, setup: this.pool.setup }, asked.command ? asked.body : s.input)
    if (result.unknown.length || !result.keys.length) {
      this.picker = result.unknown[0] || ''
      this.refresh()
      return
    }
    if (!result.prompt && !filesIn(s.attachments).length)
      return this.toast('Add a message after the mention.')
    let agents = result.keys.map((name) => {
      const agent = member(s, name)
      if (!agent) throw new Error('Model unavailable.')
      return agent
    })
    // Small talk goes to the first model. One that only draws would answer “thanks” with a picture.
    if (agents.length === 1 && !result.tags.length && !member(s, s.target) && drawsOnly(agents[0]))
      agents = [s.team.find((a) => !drawsOnly(a)) || agents[0]]
    // With one model there is nothing to compare, and no one to pass the work to. As the default in
    // Settings these stop nothing: one model then just answers.
    const alone = agents.length === 1 && (s.team.length === 1 || !!result.tags.length)
    const earlier = current(s.messages).some(
      (m) => m.author !== 'You' && m.author !== agents[0].handle && !m.error,
    )
    if (asked.command && alone && (asked.mode === 'Parallel' || (asked.mode === 'Handoff' && !earlier))) {
      if (s.team.length === 1) this.picker = ''
      return this.toast(
        (s.team.length === 1 ? 'Add another model to use ' : 'Mention another model, or @all, to use ') +
          asked.mode +
          '.',
      )
    }
    const photos = s.attachments?.filter((item) => item.kind === 'image').length
    if (photos) {
      const skipped = agents.filter((a) => !supportsImages(a, photos))
      agents = agents.filter((a) => supportsImages(a, photos))
      const reader = agents.length ? undefined : this.standIn((a) => supportsImages(a, photos) && !drawsOnly(a))
      if (reader) agents = [reader]
      else if (skipped.length)
        this.toast(
          shown(skipped) + ' can’t read ' + (photos > 8 ? 'this many ' : '') + 'photos, so they skip this message.',
        )
    }
    const chats = (s.attachments || []).filter((item) => item.kind === 'chat')
    const files = s.attachments?.filter((item) => item.kind !== 'chat')
    // A conversation on its own still needs a message for the models to answer.
    const text = s.input.trim() || (chats.length && !files?.length ? 'Continue this conversation.' : '')
    const user: Turn = {
      attachments: files?.length ? files : undefined,
      id: crypto.randomUUID(),
      time: Date.now(),
      author: 'You',
      text,
      request: result.prompt || text || 'Review the attached material.',
      replyTo: s.quoteId,
      recipients: agents.map((a) => a.handle),
      parallel: (asked.mode === 'Parallel' && agents.length > 1) || undefined,
      ...((s.guest || s.shared) && { by: this.db.name, byId: this.db.user }),
    }
    const added = chats.flatMap((item) => chatTurns(item))
    const old = this.editing && latestRound(s.messages)
    // The edited message and the replies to it make way for the new one.
    if (old?.[0]?.id === this.editing?.id) (added[0] || user).replaces = old?.map((m) => m.id)
    const messages = current([...s.messages, ...added, user])
    const view = { ...s, mode: asked.mode, messages, input: '' }
    const prompts = agents.map((a) => buildPrompt(view, a, 'reply', '', '', [], readsUpTo(a, view)))
    const long = (text: string) => prompts.some((prompt) => !prompt.includes(text))
    if (user.attachments?.some((item) => 'text' in item && long(item.text)))
      this.toast('Too long to read whole, so models get the parts that match your question.')
    if (added.length)
      s.imports = { ...s.imports, ...Object.fromEntries(chats.map((c) => [c.id, { label: c.name }])) }
    // With two or more names, the words between them say who is asked.
    const names = !result.everyone && agents.length > 1 ? result.tags : []
    void this.begin(s, view, user, agents, added, names)
  }
  // Deletes every copy of a file. It cannot be undone.
  /** Keeps files that belong to no chat. Each is its own record, so two open tabs cannot overwrite each other. */
  addFiles = async (files: File[]) => {
    const failed: string[] = []
    let added = 0
    for (const file of files)
      try {
        const { item, data } = await readFile(file)
        const record = fileRecord(item, this.db.defaults, data)
        this.db.files.unshift(record)
        this.writer.session(record)
        added++
        this.refresh()
      } catch (e) {
        failed.push((e as Error).message)
      }
    await this.writer.flush()
    if (failed.length)
      this.toast(
        failed[0] + (failed.length > 1 ? ' ' + (failed.length - 1) + ' more couldn’t be added.' : ''),
      )
    else if (added) this.toast(added > 1 ? added + ' files added.' : 'File added.')
  }
  deleteFile = async (copies: Saved[]) => {
    if (copies.some((file) => this.runs.has(file.session.id))) return this.toast('Wait for the replies to finish.')
    try {
      for (const { session: s, item } of copies.filter((file) => canDelete(file, this.db.user))) {
        if (s.library) {
          this.db.files = this.db.files.filter((f) => f !== s)
          this.writer.remove(s.id)
          await this.writer.flush()
          continue
        }
        await this.writer.flush()
        const path = sharedPath(s.guest?.owner || this.db.user, s.id) + '/files/' + item.id
        const response = await request(path, undefined, undefined, 'DELETE').catch((e) => {
          // Another tab or person got there first.
          if (!(e instanceof RequestError && e.status === 404)) throw e
        })
        if (s.guest) {
          // Only their own messages change. The next check drops the file elsewhere if it is gone there too.
          s.messages = s.messages.map((m) => (m.byId === this.db.user ? withoutFile(m, item.id) : m))
          s.attachments = s.attachments?.filter((a) => a.id !== item.id)
          // It can repeat what the file said, and the next save would put it back.
          delete s.summary
          continue
        }
        if (response) this.writer.revised(s.id, (await response.json()).revision)
        const messages = s.messages.map((m) => withoutFile(m, item.id))
        const versions = s.versions.map((v) => withoutCopies(v, item.id))
        const kept = forgetFile({ ...s, messages: [], versions: [] }, item.id)
        if (!kept.summary) delete s.summary
        Object.assign(s, kept, { messages, versions })
      }
      this.toast('File deleted.')
    } catch (e) {
      this.toast('Couldn’t delete the file. ' + (e as Error).message)
    }
    this.refresh()
  }
  // Continue from one answer. The others are left out of the page and of later prompts until it is undone.
  pick = (asked: Turn, reply?: Turn) => {
    if (this.viewOnly()) return
    const picks = { ...this.session.picks }
    if (reply) picks[asked.id] = reply.id
    else delete picks[asked.id]
    this.session.picks = picks
    // A summary that covers these answers was written before the choice, so it starts again.
    const ids = current(this.session.messages).map((m) => m.id)
    if (ids.indexOf(asked.id) <= ids.indexOf(this.session.summary?.through || ''))
      delete this.session.summary
    this.save()
  }
  // The message being edited, and what was in the box before.
  editing?: { id: string; input: string; attachments?: Session['attachments']; quoteId?: string }
  edit = (turn: Turn) => {
    const s = this.session
    if (this.viewOnly() || this.run) return
    if (this.editing) this.cancelEdit()
    this.editing = { id: turn.id, input: s.input, attachments: s.attachments, quoteId: s.quoteId }
    s.attachments = turn.attachments?.filter((item) => item.kind !== 'deleted')
    s.quoteId = turn.replyTo
    this.input(turn.text)
    this.save(s)
    requestAnimationFrame(() => document.getElementById('input')?.focus())
  }
  // A file can be deleted while the message box is put aside for an edit.
  private kept(items: Session['attachments']) {
    return items?.filter((item) => !this.session.gone?.includes(item.id))
  }
  cancelEdit = () => {
    if (!this.editing) return
    const { input, attachments, quoteId } = this.editing
    this.editing = undefined
    // Already gone when its session was deleted or locked (#325).
    if (!this.session) return
    Object.assign(this.session, { input, attachments: this.kept(attachments), quoteId })
    this.save()
  }
  // Asks the same model again, with what it saw the first time.
  redo = (turn: Turn) => {
    const s = this.session
    if (this.viewOnly() || this.run) return
    const agent = this.writerOf(s, turn)
    if (!agent || !isReady(agent, this.db.library))
      return this.toast('Add ' + labelOf(s, turn.author) + ' to this session to try again.')
    const messages = current(s.messages)
    const before = messages.slice(0, messages.indexOf(turn))
    const asked = before.findLast((m) => m.author === 'You')
    if (!asked) return
    const view = {
      ...s,
      mode: readCommand(asked.text, s.mode).mode,
      quoteId: asked.replyTo,
      messages: before,
    }
    void this.again(s, view, asked, agent, turn)
  }
  // Someone named in the latest message who was not asked: ask them now.
  askToo = (asked: Turn, name: string) => {
    const s = this.session
    if (this.viewOnly() || this.run) return
    const agent = member(s, name)
    if (!agent || !isReady(agent, this.db.library))
      return this.toast('Add ' + labelOf(s, name) + ' to this session to ask it.')
    const turn = { ...asked, recipients: [name], mentioned: undefined }
    const view = {
      ...s,
      mode: readCommand(asked.text, s.mode).mode,
      quoteId: asked.replyTo,
      messages: current(s.messages).map((m) => (m.id === asked.id ? turn : m)),
    }
    void this.again(s, view, turn, agent)
  }
  private again = async (s: Session, view: Session, asked: Turn, agent: Agent, old?: Turn) => {
    if (this.runs.has(s.id)) return
    view.announce = this.announced.has(asked.id)
    view.artists = s.team.filter((a) => asked.recipients?.includes(a.handle) && drawsOnly(a)).map((a) => a.handle)
    const run = this.start(s, [agent], { redo: old?.id })
    this.refresh()
    let done: Turn | undefined
    try {
      const items = await this.readLinks(run, view, agent)
      if (run.controller.signal.aborted) return
      await runRound(withFiles(view, items), [agent], {
        signal: run.controller.signal,
        live: complete,
        missing: missingLinks,
        ...this.drawing(s, asked),
        solo: true,
        person: (asked.by || this.db.name).trim().split(/\s+/)[0],
        onStep: (event) => {
          if (!this.going(run)) return
          if (event.done) done = event.done
          else this.paint(run, event)
        },
      })
    } finally {
      this.finish(run)
    }
    if (!done || run.controller.signal.aborted) return
    // A failed retry never costs the person a reply they already have.
    if (done.error && old && !old.error) return this.toast('Couldn’t get a new reply. ' + done.error)
    const round = latestRound(s.messages)
    s.messages.push(old ? { ...done, replaces: [old.id], replyTo: old.replyTo, note: old.note } : done)
    s.updated = Date.now()
    for (const m of round) delete s.comparisons?.[m.id]
    if (old && s.picks?.[asked.id] === old.id) s.picks = { ...s.picks, [asked.id]: done.id }
    this.save(s)
    if (asked.parallel)
      void this.compare(s, asked.request || asked.text, latestRound(s.messages).slice(1), s.team)
    if (done.synthesis) void this.writeAsked(s, asked, [done])
  }
  private readLinks = async (run: Run, view: Session, agent: Agent) => {
    const found = await readLinks(view, {
      me: this.db.user,
      agent,
      signal: run.controller.signal,
      start: (names) => {
        run.reading = names
        this.refresh()
      },
    })
    if (run.reading) {
      run.reading = undefined
      this.refresh()
    }
    return found
  }
  private paint = (run: Run, event: Step) => {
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
  // Rounds whose replies are being compared, by the ID of the last reply.
  comparing = new Set<string>()
  // Runs after the round, so the person can already type the next message.
  compare = async (s: Session, asked: string, turns: (Turn | undefined)[], agents: Agent[]) => {
    const replies = comparable(turns)
    // Side by side, replies are shown as they finish, which need not be the order they were asked in.
    const last = s.messages.findLast((m) => replies.some((t) => t.id === m.id))
    const agent = agents.find((a) => a.handle === replies[0]?.author)
    if (!last || !agent) return
    this.comparing.add(last.id)
    this.refresh()
    const shown = labels(s)
    const found = await compareReplies(asked, replies.map((t) => ({ ...t, author: labelOf(s, t.author) })), agent)
    // Saved by handle, so a card follows a name that changes.
    for (const { views } of found?.differ || [])
      for (const view of views) view.name = [...shown].find(([, label]) => label === view.name)?.[0] || view.name
    this.comparing.delete(last.id)
    if (!found || accessOf(s) === 'view' || !this.holds(s)) return this.refresh()
    // ponytail: the whole map is saved with the session's settings, so only the latest 40 rounds keep a card.
    s.comparisons = Object.fromEntries(
      [...Object.entries(s.comparisons || {}), [last.id, found]].slice(-40),
    )
    this.save(s)
  }
  begin = async (
    s: Session,
    view: Session,
    user: Turn,
    agents: Agent[],
    added: Turn[] = [],
    names: string[] = [],
  ) => {
    if (this.runs.has(s.id) || !agents.every((a) => isReady(a, this.db.library))) return
    const run = this.start(s, agents)
    const subject = (user.text ? user.request : user.attachments?.[0]?.name || user.request) || ''
    // The word-trimmed title shows at once. A model title replaces it later, unless the user renamed it.
    let fallback = ''
    if (s.title === 'New session') {
      s.title = titleFrom(subject)
      // A temporary session shows no title, so no model reads it for one.
      if (!s.guest && s !== this.temporary) fallback = s.title
    }
    s.messages.push(...added, user)
    s.updated = Date.now()
    // What was in the box before the edit goes back.
    const { input = '', attachments, quoteId } = this.editing || {}
    this.editing = undefined
    Object.assign(s, { input, attachments: this.kept(attachments), quoteId })
    const linked = this.readLinks(run, view, agents[0])
    const filing = readFiling(view, agents[0])
    const wish = agents.some(drawingOf) ? this.wish(view, user, agents[0]) : undefined
    this.refresh()
    const may = maySynthesize(user.text)
    if (names.length > 1 || may) {
      // A saved message never changes, so this one is shown now and saved once it is read.
      const listed = names.length > 1 ? names : [agents[0].handle]
      // Nothing waits for this one until the synthesis is written.
      if (may) this.kinds.set(user.id, readKind(user.text, agents[0]))
      const said = user.request || user.text
      const inChat = allPictures(current(s.messages))
      const [reading, alone, placing] = await Promise.all([
        readMessage(user.text, listed.map((name) => labelOf(s, name)), agents[0]),
        may && onlySynthesis(said, agents[0]),
        may ? readPlacing(said, inChat.map((p) => p.name), agents[0]) : undefined,
      ])
      if (reading) this.readings.set(user.id, reading)
      const placed = placing?.pictures.map((i) => inChat[i]) || []
      if (placing && (placed.length || placing.made))
        this.placings.set(user.id, { pictures: placed, made: placing.made, text: placing.text })
      // “Add the image to the synthesis” is read as changing that image, by 26 of 28 (#307).
      if (reading?.synthesis && !placing?.made && (alone || placed.length))
        this.wishes.set(user.id, Promise.resolve({ picture: 'no', shape: '', count: 1 }))
      // An attached file may hold more to answer, unless it is the picture to add.
      // Tandem does this itself, so any model can say so.
      const adds = !!placed.length && !placing?.text && !placing?.made
      const only = alone && !placing?.made && (!user.attachments?.length || adds)
      const chosen = (reading?.asked || []).flatMap(
        (label) => agents.find((a) => labelOf(s, a.handle) === label) ?? [],
      )
      if (names.length < 2) user.synthesis = reading?.synthesis
      else if (reading && chosen.length) {
        const mentioned = names.filter((name) => !chosen.some((a) => a.handle === name))
        agents = run.agents = chosen
        Object.assign(user, {
          recipients: chosen.map((a) => a.handle),
          synthesis: reading.synthesis,
          parallel: (user.parallel && chosen.length > 1) || undefined,
          ...(mentioned.length && { mentioned }),
        })
      }
      // There is nothing to answer, so one model says what it will write, and then writes it.
      if (reading?.synthesis && only) {
        const writer = agents.find((a) => !drawsOnly(a)) || (!adds && this.standIn((a) => !drawsOnly(a)))
        agents = run.agents = [writer || agents[0]]
        user.recipients = [agents[0].handle]
        user.parallel = undefined
        view.announce = true
        this.announced.add(user.id)
      }
    }
    if (agents.length > 1 && !user.parallel && needsReading(s)) {
      await this.placeRoles(s)
      Object.assign(view, { team: s.team, roles: s.roles, lead: s.lead })
      // Named models keep the order the message gives them.
      if (!names.length) {
        const place = (a: Agent) => memberNames(s).indexOf(a.handle)
        agents = run.agents = agents.slice().sort((a, b) => place(a) - place(b))
        user.recipients = agents.map((a) => a.handle)
      }
    }
    const picture = (await (wish && this.wish(view, user, agents[0])))?.picture
    if (picture === 'no') {
      const writers = agents.filter((a) => !drawsOnly(a))
      let others: Agent[] = []
      // Nobody wants a picture of “thanks”. Named next to one that writes, a model that only draws still makes one.
      if (writers.length) others = names.length ? [] : writers
      else if (!this.announced.has(user.id)) {
        // Best one that can see the pictures in the chat, when there are any to ask about.
        const sees = allPictures(current(s.messages)).length && this.standIn((a) => !drawsOnly(a) && supportsImages(a))
        const other = sees || this.standIn((a) => !drawsOnly(a))
        if (other) others = [other]
      }
      if (others.length && (others.length < agents.length || others[0] !== agents[0])) {
        agents = run.agents = others
        user.recipients = others.map((a) => a.handle)
        user.parallel = (user.parallel && others.length > 1) || undefined
      }
    }
    view.artists = agents
      .filter((a) => drawsOnly(a) || (drawingOf(a) && picture && picture !== 'no'))
      .map((a) => a.handle)
    const items = await linked
    const wanted = await filing
    if (wanted) user.filing = wanted
    this.save(s)
    if (run.controller.signal.aborted) return
    let turns: (Turn | undefined)[] = []
    try {
      turns = await runRound(withFiles(view, items), agents, {
        signal: run.controller.signal,
        live: complete,
        missing: missingLinks,
        ...this.drawing(s, user),
        person: (user.by || this.db.name).trim().split(/\s+/)[0],
        onStep: (event) => {
          if (!this.going(run)) return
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
                if (!title || s.title !== expected || !this.holds(s)) return
                s.title = title
                this.save(s)
              })
            }
          } else this.paint(run, event)
        },
      })
    } finally {
      this.finish(run)
    }
    if (run.controller.signal.aborted) return
    // One after another, each model has read the others and can disagree itself.
    if (user.parallel) void this.compare(s, user.request || user.text, turns, view.team)
    void this.summarise(s, view.team)
    void this.writeAsked(s, user, turns)
  }
  private wishes = new Map<string, Promise<Wish | undefined>>()
  private wish = (view: Session, asked: Turn, agent: Agent) => {
    const known = this.wishes.get(asked.id)
    if (known) return known
    const reading = readWish(asked.request || asked.text, lastPictures(view.messages).map((p) => p.name), agent)
    this.wishes.set(asked.id, reading)
    return reading
  }
  /** How the models of a round make pictures (ADR-0063). */
  private drawing = (s: Session, asked: Turn): Pick<Runner, 'draw' | 'sees' | 'reads'> => ({
    sees: supportsImages,
    reads: readsUpTo,
    draw: async (view, agent, signal, show) => {
      const can = drawingOf(agent)
      if (!can) return
      if (drawsOnly(agent) && !asked.synthesis) show(1)
      const wish = await this.wish(view, asked, agent)
      if (!drawsOnly(agent) && (!wish || wish.picture === 'no')) return
      const placing = this.placings.get(asked.id)
      if (placing && !placing.text && !placing.made) return { text: 'I’ll add it to the synthesis.' }
      const { shape, exact } = fitShape(wish?.shape || '', can)
      const count = Math.min(wish?.count ?? 1, mostPictures)
      show(count || 1)
      const since = view.messages.slice(view.messages.findIndex((m) => m.id === asked.id) + 1)
      // Its own pictures from this round: another model sent them back to be changed.
      const mine = lastPictures(since.filter((m) => m.author === agent.handle))
      const last = lastPictures(view.messages)
      const meant = count === 1 && last[wish?.which?.[0] ?? -1]
      const before = mine.length ? mine : wish?.picture !== 'change' ? [] : meant ? [meant] : last
      // One picture starts from one. For several, their descriptions say which each starts from.
      const earlier = can.references
        ? before.filter((p) => imageSource(view, p.id)).slice(count === 1 ? -1 : 0)
        : []
      const plans = await describePictures(
        view,
        asked,
        earlier.map((p) => p.name),
        count,
        (m) => (m.author === 'You' ? m.by || 'Person' : labelOf(view, m.author)),
        agent,
        earlier.length === last.length && !mine.length ? wish?.which : undefined,
      )
      const wanted = Math.max(wish?.count || 0, plans.length)
      plans.splice(mostPictures)
      if (plans.length !== count) show(plans.length)
      const make = async (plan: Plan) => {
        const { prompt, from } = plan
        const start = from === undefined ? undefined : imageSource(view, earlier[from].id)
        const sources = [start, ...(imageInputs(view, asked) || [])].filter((src) => !!src).slice(0, can.references)
        const file = await makePicture(
          agent,
          {
            prompt,
            ...(shape && { shape }),
            ...(sources.length && { references: await Promise.all(sources.map((src) => portable(src))) }),
          },
          signal,
        )
        const data = await keepPicture(file)
        return { item: { kind: 'image' as const, id: newKey(), name: pictureName(plan), ai: true as const }, data }
      }
      const made: PromiseSettledResult<Awaited<ReturnType<typeof make>>>[] = []
      // Four at a time. Each asks the server every two seconds whether it is ready.
      let next = 0
      const work = async () => {
        while (next < plans.length && !signal.aborted) {
          const i = next++
          ;[made[i]] = await Promise.allSettled([make(plans[i])])
        }
      }
      await Promise.all([work(), work(), work(), work()])
      signal.throwIfAborted()
      const pictures = made.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
      const failed = made.find((r) => r.status === 'rejected')
      if (failed && !pictures.length) throw failed.reason
      s.images = { ...s.images, ...Object.fromEntries(pictures.map(({ item, data }) => [item.id, data])) }
      const shaped = exact
        ? ''
        : shape
          ? labelOf(s, agent.handle) + ' can’t make ' + wish!.shape + ', so this is ' + shape + '.'
          : labelOf(s, agent.handle) + ' chooses the shape itself.'
      const text = [
        failed && pictures.length + ' of ' + plans.length + ' pictures were made. The others failed: ' + failed.reason.message,
        wanted > mostPictures && 'One reply holds ' + mostPictures + ' pictures, so ask again for the rest.',
        shaped,
      ]
      return { pictures, text: text.filter(Boolean).join(' ') }
    },
  })
  // A model writes the synthesis only when the person's message asks for it, once for each message.
  private written = new Set<string>()
  private readings = new Map<string, Reading>()
  private kinds = new Map<string, Promise<string>>()
  private announced = new Set<string>()
  private placings = new Map<string, Omit<Placing, 'pictures'> & { pictures: ReturnType<typeof allPictures> }>()
  private writeAsked = async (s: Session, asked: Turn, turns: (Turn | undefined)[]) => {
    const writes = (name = '') => !drawsOnly(member(s, name) || {})
    const replies = turns.filter((t): t is Turn => !!t && !t.error && writes(t.author))
    // The first model asked writes it, and the others were told so. If that one failed, another does.
    const by =
      (asked.synthesis && replies.find((t) => t.author === asked.recipients?.find(writes))) ||
      replies.find((t) => t.synthesis) ||
      (asked.synthesis ? replies.at(-1) : undefined)
    const agent = by && this.writerOf(s, by)
    if (asked.synthesis === false || accessOf(s) === 'view') return
    // What the person saved themselves meanwhile does not count as having written it.
    if (this.written.has(asked.id) || s.versions.some((v) => v.time > asked.time && v.tag !== 'Manual edit')) return
    const placing = asked.synthesis ? this.placings.get(asked.id) : undefined
    const made = placing?.made ? allPictures(turns.flatMap((t) => (t && !t.error ? [t] : []))) : []
    const items = [...(placing?.pictures || []), ...made]
    if (placing && !placing.text) return this.place(s, asked, items)
    if (!agent) return
    // The model's word is not enough: the message itself is read before anything is written.
    const [reading, kind] = await Promise.all([
      this.readings.get(asked.id) || readMessage(asked.text, [labelOf(s, agent.handle)], agent),
      this.kinds.get(asked.id) || readKind(asked.text, agent),
    ])
    if (!(asked.synthesis || reading?.synthesis)) return this.toast('Open Synthesis to have it written.')
    this.written.add(asked.id)
    // The person may have sent the next message already.
    while (this.runs.has(s.id)) await this.changed()
    if (accessOf(s) === 'view' || !this.holds(s)) return
    // An open edit is saved as a version first, so the model builds on it and nothing is lost.
    if (s.workingDraft !== undefined && !commitDraft(s)) discardDraft(s)
    if (kind && kind.toLowerCase() !== s.context.format.toLowerCase()) s.context = { ...s.context, format: kind }
    if (s === this.session) {
      this.contextOpen = false
      this.right = true
    }
    await this.writeDraft(s, agent, asked.request || asked.text, items.map(imageLine))
  }
  /** Closes what is open over the session, but never over another one that is on screen. */
  private onScreen(s: Session) {
    if (s === this.session) this.show(null)
    else this.refresh()
  }
  /** Puts pictures at the end of the synthesis. Nothing else changes, so no model writes and there is nothing to review. */
  private place = (s: Session, asked: Turn, items: ReturnType<typeof allPictures>) => {
    if (!items.length) return this.toast('No picture was made, so the synthesis stays as it is.')
    this.written.add(asked.id)
    const last = s.versions.at(-1)
    const added = (text = '') => placeImages(text, items.map(imageLine), text)
    const text = added(last?.text)
    // Also in an open edit or a rewrite that waits for review, so saving either one keeps the picture.
    if (s.workingDraft !== undefined) s.workingDraft = added(s.workingDraft)
    if (s.proposal) s.proposal = { ...s.proposal, text: added(s.proposal.text) }
    if (s === this.session) {
      this.contextOpen = false
      this.right = true
    }
    if (text === last?.text.trim() && s.workingDraft === undefined) return this.toast('The picture is already in the synthesis.')
    // It holds no more of the chat than before, so Update synthesis still reads the newer messages.
    // “Synthesis” in front shows the AI label, which a person's own photo does not need.
    snapshot(s, text, items.some((i) => i.ai) ? 'Synthesis · Picture added' : 'Picture added', {
      at: last?.at ?? 0,
      context: last?.context ?? s.context,
      cover: savedCover(s),
    })
    this.save(s)
    this.onScreen(s)
  }
  private summarising = new Set<string>()
  // Also runs after the round. Until it is done, models get the older messages cut short, as before.
  summarise = async (s: Session, agents: Agent[]) => {
    const turns = unsummarised(relabel(s))
    const agent = agents.find((a) => a.accountId && !drawsOnly(a))
    if (!turns.length || !agent || this.summarising.has(s.id)) return
    const before = s.summary
    const picks = JSON.stringify(s.picks)
    this.summarising.add(s.id)
    const text = await summarise(before?.text || '', turns, agent)
    this.summarising.delete(s.id)
    if (!text || accessOf(s) === 'view' || !this.holds(s)) return
    // Someone else's summary, or another answer chosen meanwhile, makes this one out of date.
    if (s.summary?.through !== before?.through || JSON.stringify(s.picks) !== picks) return
    s.summary = { text, through: turns.at(-1)!.id }
    this.save(s)
  }
  finish = (run: Run) => {
    if (!this.going(run)) return
    if (run.frame) cancelAnimationFrame(run.frame)
    this.runs.delete(run.id)
    this.reconcile()
    this.refresh()
  }
  stop = () => this.stopIn(this.session)
  private stopIn(s: Session) {
    const run = this.runs.get(s.id)
    if (!run) return
    run.controller.abort()
    this.finish(run)
  }
  restore = (version: Version) => {
    const s = this.session
    if (accessOf(s) !== 'owner') return this.toast('Only the owner can restore a version.')
    if (this.run || s.workingDraft !== undefined || s.proposal)
      return this.toast('Finish the open draft before restoring a version.')
    if (version.number === s.versions.at(-1)?.number) return
    snapshot(s, version.text, 'Restored v' + version.number, {
      ...version,
      cover: savedCover(s, version),
    })
    this.save(s)
    this.show(null)
  }
  deleteVersion = async (version: Version) => {
    const s = this.session
    if (this.run || s.workingDraft !== undefined || s.proposal)
      return this.toast('Finish the open draft before deleting a version.')
    try {
      await this.writer.flush()
      if (this.writer.pending()) return
      if (s !== this.temporary) {
        const path = 'sessions/' + encodeURIComponent(s.id) + '/versions/' + version.number
        const response = await request(path, undefined, undefined, 'DELETE')
        this.writer.revised(s.id, (await response.json()).revision)
      }
    } catch (e) {
      return this.toast('Couldn’t delete the version. ' + (e as Error).message)
    }
    Object.assign(s, withoutVersions(s, [version.number]))
    // Its pictures go too, unless another version or a message uses them.
    pruneImages(s)
    this.save(s)
    if (!s.versions.length && this.modal === 'history') this.show(null)
    this.toast('v' + version.number + ' deleted')
  }
  publish = (s: Session, version: Version) => {
    if (accessOf(s) === 'view')
      return this.toast('You can view this session. Ask the owner for edit access.')
    // Numbered now: someone else's version may have arrived while this one was written or reviewed.
    s.versions.push({ ...version, number: nextVersion(s) })
    s.updated = version.time
    this.save(s)
    this.onScreen(s)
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
    void this.writeDraft(s, a)
  }
  writeDraft = async (s: Session, a: Agent, wanted?: string, pictures?: string[]) => {
    if (this.runs.has(s.id) || !isReady(a, this.db.library)) return
    const run = this.start(s, [a], { draft: '' })
    this.onScreen(s)
    try {
      // Changes that still wait for review are built on, without the ones that were rejected.
      const last = s.versions.at(-1)
      const waiting = last && s.proposal && {
        ...s.proposal,
        text: apply(compare(last.text, s.proposal.text), s.decisions),
      }
      const v = await synthesize(
        waiting ? { ...s, versions: [...s.versions, waiting] } : s,
        a,
        complete,
        run.controller.signal,
        (text) => {
          run.draft = text
          this.refresh()
        },
        wanted,
        missingLinks,
        pictures,
        readsUpTo,
      )
      if (!this.going(run) || accessOf(s) === 'view') return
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
