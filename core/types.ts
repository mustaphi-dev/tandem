export type Agent = {
  family: string
  handle: string
  accountId?: string
  modelId?: string
  name?: string
  pricing?: { prompt?: string | number; completion?: string | number }
}
export type Role = { name: string; task: string }
export type Team = { team: Agent[]; roles: Record<string, Role>; lead?: string; target?: string }
export type Context = { brief: string; audience: string; constraints: string; format: string }
export type Turn = {
  id: string
  author: string
  text: string
  time: number
  request?: string
  note?: string
  manual?: boolean
  simulated?: boolean
  family?: string
  live?: boolean
  takeaway?: string
  error?: string
  role?: string
  originalModel?: string
  importId?: string
  replyTo?: string
  recipients?: string[]
  section?: number
}
export type Version = {
  text: string
  number: number
  tag: string
  at: number
  context: string
  time: number
}
export type Session = Team & {
  id: string
  title: string
  mode: string
  updated: number
  input: string
  lead: string
  target: string
  context: Context
  messages: Turn[]
  versions: Version[]
  quoteId?: string
  cover?: boolean
  imports?: Record<string, { label: string; url?: string }>
  workingDraft?: string
  draftBase?: { at: number; context: string }
}
export type Account = { id: string; name: string }
export type Settings = { library: Team; accounts: Account[]; name: string; enter: boolean }
export type Workspace = Settings & { sessions: Session[]; active: string }
export type Generation = 'reply' | 'synthesis'
export type Call = { agent: Agent; prompt: string; kind: Generation; signal: AbortSignal }
export type Stream = (request: Call) => AsyncIterable<string>
