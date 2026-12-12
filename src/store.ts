import type { Agent, Session, Turn, Workspace, Version } from '../core/types.ts'
import { runRound, recipients, synthesize, type Step } from '../core/runner.ts'
import { simulateSpeaker, simulatedDraft } from '../core/simulation.ts'
import { buildPrompt, rate } from '../core/prompt.ts'
import { freshSession, exampleData, snapshot, titleFrom, role, consolidate } from './workspace.js'
import {
  availableModels,
  selectConfigured,
  reconcileSession,
  prepareWorkspace,
  attachNamed,
  isReady,
  selectModels,
} from './library.js'
import { member, addMember, route, memberNames, type Range } from './models.ts'
import { accountModels, complete } from './openrouter.ts'
import { createWriter, localCopy, openWorkspace } from './storage.ts'
import { panelState } from './shortcuts.js'
import { openImporter } from './imports/dialog.js'
import { makeSession } from './imports/session.js'
import { icons } from './icons.js'
export type Setup = { agent: Agent; status: string; mention?: Range & { draft: string } }
export type Modal =
  | 'context'
  | 'roles'
  | 'search'
  | 'session'
  | 'settings'
  | 'history'
  | 'help'
  | 'synthesize'
  | 'confirm'
  | 'message'
  | 'delete'
  | 'mode'
  | 'importInfo'
  | 'migrate'
export type Confirmation = {
  action: () => void
  kind: 'reply' | 'synthesis'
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
const compact = () => matchMedia('(max-width:1080px)').matches
const mobile = () => matchMedia('(max-width:820px)').matches
export class Store {
  db: Workspace
  writer: ReturnType<typeof createWriter>
  listeners = new Set<() => void>()
  version = 0
  getSnapshot = () => this.version
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  refresh = () => {
    this.version++
    this.listeners.forEach((fn) => fn())
  }
  left = !compact()
  right = !mobile()
  expanded = false
  directory = location.hash === '#integrations'
  modal: Modal | null = null
  setup?: Setup
  message?: Turn
  confirmation?: Confirmation
  notice = ''
  error = ''
  timer?: ReturnType<typeof setTimeout>
  activeRole = ''
  picker: string | null = null
  pendingMention?: Setup['mention']
  legacy = localCopy()
  run?: {
    id: string
    controller: AbortController
    steps: Map<number, Step>
    draft?: string
    agents: Agent[]
  }
  constructor(boot: Bootstrap) {
    this.db = boot.db
    this.writer = createWriter(boot.records, (msg) => {
      if (msg !== this.error) {
        this.error = msg
        this.refresh()
      }
    })
    const flush = () => void this.writer.flush()
    addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush()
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
  toggle = (panel: string) => {
    const next = panelState(panel, this.left, this.right)
    this.left = next.left
    this.right = next.right
    if (panel !== 'left') this.expanded = false
    if (mobile() && this.left && panel !== 'right') this.right = false
    this.refresh()
  }
  navigate = (directory: boolean, setup?: Setup) => {
    this.pendingMention = undefined
    this.setup = setup
    this.directory = directory
    this.modal = null
    this.picker = null
    if (compact()) this.left = false
    const hash = directory ? '#integrations' : '#workspace'
    if (location.hash !== hash) history.pushState(null, '', hash)
    this.refresh()
  }
  use = (s: Session) => {
    this.db.active = s.id
    sessionStorage.setItem('tandem.active', s.id)
    this.expanded = false
    if (mobile()) this.right = false
    this.navigate(false)
    requestAnimationFrame(() => document.getElementById('input')?.focus({ preventScroll: true }))
  }
  create = (text = '') => {
    let s = this.db.sessions.find(
      (s) =>
        s.title === 'New session' &&
        !s.input &&
        !s.messages.length &&
        !s.versions.length &&
        !s.workingDraft &&
        !s.team.length &&
        !s.context.brief &&
        !s.context.constraints &&
        !s.context.audience &&
        s.mode === 'Co-create',
    )
    if (!s) {
      s = freshSession()
      this.db.sessions.unshift(s)
    }
    this.use(s)
    if (text) {
      this.input(text)
      this.send()
    }
  }
  example = () => {
    const existing = this.db.sessions.find((s) => s.cover)
    if (existing) return this.use(existing)
    const demo = exampleData().sessions[0] as Session
    for (const m of demo.team) {
      if (!member(this.db.library, m.handle)) addMember(this.db.library, m, role(demo.roles[m.handle].name))
    }
    reconcileSession(demo, this.db.library)
    this.db.sessions.unshift(demo)
    this.settings()
    this.save(demo)
    this.use(demo)
  }
  migrate = () => {
    if (!this.legacy) return
    const old = this.legacy
    prepareWorkspace(old)
    for (const account of old.accounts)
      if (!this.db.accounts.some((a) => a.id === account.id)) this.db.accounts.push(account)
    for (const m of old.library.team)
      if (!member(this.db.library, m.handle)) addMember(this.db.library, m, old.library.roles[m.handle])
    for (const s of old.sessions) {
      if (this.db.sessions.some((t) => t.id === s.id)) continue
      reconcileSession(s, this.db.library)
      this.db.sessions.push(s)
      this.writer.session(s)
    }
    this.settings()
    void this.writer.flush().then(() => {
      if (this.error) return
      localStorage.setItem('tandem.migrated', 'true')
      this.legacy = null
      this.use(this.db.sessions.find((s) => s.id === old.active) || this.session)
    })
  }
  backup = () =>
    download(
      { format: 'tandem-workspace-v2', exported: new Date().toISOString(), ...this.db },
      'tandem-workspace.json',
    )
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
        if (options.target) Object.assign(options.target, session)
        else this.db.sessions.unshift(session)
        this.use(options.target || session)
        this.save()
      },
    })
  }
  input = (text: string, caret?: number) => {
    const s = this.session
    s.input = text
    if (text.includes('@')) attachNamed(s, this.pool, caret)
    this.save()
  }
  choose = (handles: string[]) => {
    selectModels(this.session, this.pool, handles)
    this.save()
  }
  configured = (handle: string, setup?: Setup) => {
    if (setup) {
      selectConfigured(this.session, this.db.library, { handle, mention: setup.mention })
      this.save()
      this.use(this.session)
    }
    this.settings()
    this.toast('@' + handle + (setup ? ' added to this session' : ' added to My models'))
  }
  confirm = (s: Session, agents: Agent[], kind: Confirmation['kind'], action: () => void) => {
    const rows = agents
      .filter((a) => a.accountId)
      .map((a) => ({
        handle: a.handle,
        account: this.db.accounts.find((acc) => acc.id === a.accountId)?.name,
        price: rate(accountModels(a.accountId!).find((m) => m.modelId === a.modelId)?.pricing || a.pricing),
        size: buildPrompt(s, a, kind).length,
      }))
    if (!rows.length) return action()
    this.confirmation = {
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
    if (!s.input.trim() || this.run) return
    if (reconcileSession(s, this.db.library)) this.save()
    this.input(s.input)
    const result = route({ ...s, setup: this.pool.setup }, s.input)
    if (result.unknown.length || !result.keys.length) {
      this.picker = result.unknown[0] || ''
      this.refresh()
      return
    }
    if (!result.prompt) return this.toast('Add a message after the mention.')
    const agents = recipients(s, s.input)
    const user: Turn = {
      id: crypto.randomUUID(),
      time: Date.now(),
      author: 'You',
      text: s.input.trim(),
      request: result.prompt,
      replyTo: s.quoteId,
      recipients: result.keys,
    }
    const view = { ...s, messages: [...s.messages, user], input: '' }
    this.confirm(view, agents, 'reply', () => void this.begin(s, view, user, agents))
  }
  begin = async (s: Session, view: Session, user: Turn, agents: Agent[]) => {
    if (this.run || !agents.every((a) => isReady(a, this.db.library))) return
    const run = (this.run = {
      id: s.id,
      controller: new AbortController(),
      steps: new Map<number, Step>(),
      agents,
    })
    if (s.title === 'New session') s.title = titleFrom(user.request)
    s.messages.push(user)
    s.updated = Date.now()
    s.input = ''
    delete s.quoteId
    this.save(s)
    try {
      await runRound(view, agents, {
        signal: run.controller.signal,
        live: complete,
        simulate: simulateSpeaker,
        onStep: (event) => {
          if (run !== this.run) return
          if (event.done) {
            run.steps.delete(event.index)
            s.messages.push(event.done)
            s.updated = Date.now()
            this.save(s)
          } else {
            run.steps.set(event.index, event)
            this.refresh()
          }
        },
      })
    } finally {
      this.finish(run)
    }
  }
  finish = (run: NonNullable<Store['run']>) => {
    if (this.run !== run) return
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
  publish = (s: Session, version: Version) => {
    s.versions.push(version)
    s.updated = version.time
    this.save(s)
    this.show(null)
  }
  compile = (extend: boolean) => {
    const s = this.session
    snapshot(s, consolidate(s, extend), 'Local compile')
    this.save()
    this.show(null)
  }
  synthesize = (a: Agent) => {
    const s = this.session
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
      const v = await synthesize(
        s,
        a,
        a.accountId ? complete : simulatedDraft(s),
        run.controller.signal,
        (text) => {
          run.draft = text
          this.refresh()
        },
      )
      if (run === this.run) this.publish(s, v)
    } catch (e) {
      if (!run.controller.signal.aborted) this.toast((e as Error).message)
    } finally {
      this.finish(run)
    }
  }
}
