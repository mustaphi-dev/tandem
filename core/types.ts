export type Agent = {
  family: string
  handle: string
  accountId?: string
  modelId?: string
  name?: string
  pricing?: { prompt?: string | number; completion?: string | number }
}
// What a role does for the others' work. A model reads it from the role, and nobody has to see it (ADR-0054).
export const steps = ['prepare', 'make', 'check'] as const
export type Step = (typeof steps)[number]
// `chosen` means the person moved the models themselves, so Tandem no longer sorts them.
export type Role = { name: string; task: string; step?: Step; chosen?: boolean }
// Models answer in the order of `team`. `lead` is the first one, kept for tabs with an older version.
export type Team = { team: Agent[]; roles: Record<string, Role>; lead?: string; target?: string }
export type Source = { title: string; url: string; snippet: string }
export type Context = {
  brief: string
  audience: string
  constraints: string
  format: string
  files?: Attachment[]
}
export type Attachment =
  // `from` is the file this one was copied from, so the copies count as one file.
  // `ai` marks a picture a model made here. The size keeps its place while it loads.
  | { kind: 'image'; id: string; name: string; from?: string; ai?: true; width?: number; height?: number }
  // What stays in a message after its file is deleted (ADR-0028).
  | { kind: 'deleted'; id: string; name: string }
  | { kind: 'file' | 'chart'; id: string; name: string; text: string }
  | { kind: 'link'; id: string; name: string; url: string; from?: string }
  // A conversation waiting in the message box. Sending turns `text` into separate messages.
  | { kind: 'chat'; id: string; name: string; count: number; text: string }
export type Turn = {
  attachments?: Attachment[]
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
  hasOriginalTime?: boolean
  replyTo?: string
  recipients?: string[]
  // Earlier turns this one stands in for: a retried reply or an edited message (ADR-0022).
  replaces?: string[]
  // Models the person named without asking them anything (ADR-0035).
  mentioned?: string[]
  // On a person's message: whether it asks for the synthesis, when that is known. On a reply: the model offers to write it.
  synthesis?: boolean
  // On a person's message: what it asks for in Notion. On a reply: its text is for that page, and is
  // saved there only when the person clicks (ADR-0045).
  filing?: { kind: 'add' | 'page' | 'change'; title: string }
  // Sent in Parallel to several models, so the answers show side by side.
  parallel?: boolean
  section?: number
  // Who wrote a message in a shared session.
  by?: string
  byId?: string
  // Links a model's web search returned, set on the reply that searched. Old sessions have them on
  // the person's turn instead, from the removed Wikipedia lookup.
  sources?: Source[]
}
// What the models in one round share, and where they conflict.
export type Comparison = {
  agree: { point: string; names: string[] }[]
  differ: { point: string; views: { name: string; view: string }[] }[]
}
// What anyone with a public link can read (ADR-0026).
export type PublicPage = {
  title: string
  by: string
  created: number
  messages: {
    person: boolean
    author: string
    family?: string
    simulated?: boolean
    imported?: boolean
    // Its author corrected it later in the round.
    earlier?: boolean
    text: string
    files?: number
    // Made by a model, so shown. What people attached stays private.
    pictures?: { id: string; name: string; width?: number; height?: number }[]
    sources?: { title: string; url: string }[]
  }[]
  // By the position of the round's last reply.
  comparisons: Record<string, Comparison>
  // Every picture this page may show.
  pictures?: string[]
  synthesis?: string
  // Set when only the synthesis is public (ADR-0037).
  document?: { ai: boolean; cover?: Cover; images: string[] }
}
// true identifies the original bundled cover. Uploaded covers use an image ID.
export type Cover = boolean | string
export type Version = {
  cover?: Cover
  text: string
  number: number
  tag: string
  at: number
  context: string
  time: number
  disagreements?: string[]
}
export type Session = Team & {
  id: string
  title: string
  mode: string
  pinned?: boolean
  // Holds one file added on the Files page. It is not a chat and is never listed as one (ADR-0030).
  library?: boolean
  // By link: when the person stopped using a repository or page. Attaching it again later turns it back on.
  unlinked?: Record<string, number>
  // By reply: where its text for Notion was saved, or '' when the person cancelled.
  filed?: Record<string, string>
  initialDefaults?: SessionDefaults
  updated: number
  input: string
  attachments?: Attachment[]
  lead: string
  target: string
  context: Context
  messages: Turn[]
  versions: Version[]
  // One per round, by the ID of the round's last reply.
  comparisons?: Record<string, Comparison>
  // The answer the person chose to continue from, by the ID of their message.
  picks?: Record<string, string>
  // Older messages in short, up to and including the turn `through` (ADR-0027).
  summary?: { text: string; through: string }
  // Files deleted lately, so a tab that is already open drops them too.
  gone?: string[]
  // Numbers of deleted synthesis versions. They are not used again, and open tabs drop them too.
  dropped?: number[]
  quoteId?: string
  // For one round, never saved: the reply only says that the synthesis is about to be written.
  announce?: boolean
  // For one round, never saved: who makes a picture in it.
  artists?: string[]
  cover?: boolean
  draftCover?: Cover
  // Values contain pending uploads only. Saved files use an empty string and load on demand.
  images?: Record<string, string>
  imports?: Record<string, { label: string; url?: string }>
  workingDraft?: string
  draftBase?: { at: number; context: string }
  // A model draft waiting for review against the latest version, one decision per change.
  proposal?: Version
  decisions?: (boolean | null)[]
  // The owner shared this session, or this is someone else's session you joined.
  shared?: boolean
  guest?: { owner: string; name: string; role: 'view' | 'edit' }
  members?: { id: string; name: string; role: 'view' | 'edit' }[]
}
export type Account = { id: string; name: string }
// The models every user gets without connecting an account of their own.
export const builtin = { id: 'tandem', name: 'Tandem' }
export type SessionDefaults = { mode: string; format: string }
export type Preferences = {
  timestamps: boolean
  textSize: 'Small' | 'Default' | 'Large'
  theme: 'Light' | 'Dark' | 'System'
  defaults: SessionDefaults
  pins: string[]
  // Whether help was ever opened. Until then its button has a dot.
  helpSeen: boolean
}
export type Settings = Preferences & {
  // `start` holds the models chosen last, by handle. A new session begins with them, without their roles.
  library: Team & { retired?: { agent: Agent; job: Role }[]; seeded?: boolean; start?: string[] }
  accounts: Account[]
  name: string
}
export type Workspace = Settings & {
  sessions: Session[]
  files: Session[]
  active: string
  user: string
}
export type Generation = 'reply' | 'synthesis'
// Sent by the server when an included model searches (ADR 0010).
export type SearchEvent = { search: string } | { sources: Source[] }
// A reply that was cut off goes on from this text, which replaces what came before (ADR-0056).
export type StreamEvent = SearchEvent | { text: string }
export type Call = {
  images?: string[]
  onEvent?: (event: StreamEvent) => void
  agent: Agent
  prompt: string
  kind: Generation
  signal: AbortSignal
  // This reply reviews another model's work.
  check?: boolean
}
export type Stream = (request: Call) => AsyncIterable<string>
// What an image model offers: shapes as width:height, and how many pictures it takes to work from.
export type Shapes = { shapes: string[]; references: number }
// Saved with a failed reply, so the conversation can offer the way forward.
export const tokensSpent = 'You’ve used all your included tokens. Connect your own account to continue.'
