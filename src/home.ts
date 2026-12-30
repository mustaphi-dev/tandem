import { files } from './live-files.ts'
import { builtin, type Agent, type Session, type Workspace } from '../core/types.ts'
import type { Setup, Store } from './store.ts'
import { newSession, preferences } from './session.ts'
import { availableModels, keepModel, sessionNames, starterTeam } from './library.js'
import { labels, member, memberNames, namedModels } from './models.ts'
import { readCommand } from './workspace.js'
import type { Idea } from './idea.ts'

// What the message box needs. The workspace store has it, and so does the homepage's draft.
export type ComposerStore = Pick<
  Store,
  | 'session'
  | 'pool'
  | 'picker'
  | 'pendingMention'
  | 'run'
  | 'modal'
  | 'directory'
  | 'right'
  | 'refresh'
  | 'save'
  | 'toast'
  | 'input'
  | 'choose'
  | 'addModel'
  | 'send'
  | 'stop'
  | 'navigate'
> &
  Partial<Pick<Store, 'editing' | 'cancelEdit' | 'deleteFile' | 'openSessions'>> & {
    db: Pick<Workspace, 'accounts' | 'sessions' | 'files'> & { user?: string }
    signedOut?: boolean
  }

type Options = {
  store?: Store
  draft?: Idea | null
  begin: (idea: Idea) => void
  navigate?: Store['navigate']
}
/**
 * The message being written on the homepage. Nothing here is saved or sent: `begin` hands the
 * text, chosen models and files to a new session, after sign-in when there is no store yet.
 */
export class HomeDraft implements ComposerStore {
  session: Session
  picker: string | null = null
  pendingMention?: Setup['mention']
  run = undefined
  modal = null
  directory = false
  right = false
  notice = ''
  private options: Options
  private version = 0
  private listeners = new Set<() => void>()
  private timer?: ReturnType<typeof setTimeout>
  constructor(options: Options) {
    this.options = options
    this.session = newSession(options.store?.db.defaults ?? preferences().defaults)
    const { draft } = options
    if (!draft) return
    // A draft kept before slash commands may carry a mode; show it as the slash it means.
    this.session.input =
      draft.mode && !readCommand(draft.text).command ? '/' + draft.mode + ' ' + draft.text : draft.text
    this.session.attachments = draft.attachments
    this.session.images = draft.images
    this.pick(draft.handles || [])
  }
  get signedOut() {
    return !this.options.store
  }
  get db() {
    const db = this.options.store?.db
    return {
      accounts: db?.accounts ?? [builtin],
      sessions: [this.session, ...(this.options.store?.openSessions ?? [])],
      files: db?.files ?? [],
    }
  }
  get pool(): Store['pool'] {
    const { store } = this.options
    if (!store) return { team: starterTeam, roles: {}, setup: [], labels: labels({ team: starterTeam, roles: {} }) }
    return availableModels(this.session, store.db.library) as Store['pool']
  }
  getSnapshot = () => this.version
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  refresh = () => {
    this.version++
    this.listeners.forEach((fn) => fn())
  }
  save = () => this.refresh()
  stop = () => {}
  toast = (text: string) => {
    this.notice = text
    this.refresh()
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.notice = ''
      this.refresh()
    }, 4500)
  }
  private pick(handles: string[]) {
    const { pool } = this
    const team = handles.map((name) => member(pool, name)).filter((a): a is Agent => !!a)
    this.session.team = team
    this.session.roles = Object.fromEntries(
      team.map((a) => [a.handle, pool.roles[a.handle] ?? { name: '', task: '' }]),
    )
  }
  choose = (handles: string[]) => {
    this.pick(handles)
    this.refresh()
  }
  addModel: Store['addModel'] = (model) => {
    const { store } = this.options
    if (!store) return
    const names = sessionNames(this.session, this.pool)
    const handle = keepModel(store.db.library, this.session, model)
    store.settings()
    this.choose([...names, handle])
  }
  input = (text: string, caret?: number) => {
    this.session.input = text
    const names = memberNames(this.session) as string[]
    const added = namedModels(this.pool, text, caret).filter((name) => !names.includes(name))
    if (added.length) this.pick([...names, ...added])
    this.refresh()
  }
  send = () => {
    const { input, attachments, images, team } = this.session
    if (!input.trim() && !files(attachments).length) return
    try {
      this.options.begin({
        text: input.trim(),
        mode: undefined,
        ...(team.length && { handles: team.map((a) => a.handle) }),
        ...(attachments?.length && { attachments, images }),
      })
    } catch (e) {
      this.toast((e as Error).message)
    }
  }
  navigate: Store['navigate'] = (...target) => {
    this.picker = null
    this.pendingMention = undefined
    this.options.navigate?.(...target)
  }
}

export const typeMs = 45
const hold = 50 // ticks a finished line stays, about 2 seconds
const gap = 8

// What a typewriter shows after `tick` steps: type a line, hold it, delete it twice as fast, next line.
export function typed(lines: string[], tick: number) {
  const spans = lines.map((line) => line.length + hold + Math.ceil(line.length / 2) + gap)
  let at = tick % spans.reduce((sum, span) => sum + span, 0)
  const index = spans.findIndex((span) => at < span || ((at -= span), false))
  const line = lines[index]
  const deleting = Math.max(0, at - line.length - hold)
  return { line, text: line.slice(0, Math.max(0, Math.min(at, line.length) - deleting * 2)) }
}
