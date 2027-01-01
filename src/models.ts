import { steps, type Agent, type Shapes, type Session, type Team, type Turn, type Role, type Step } from '../core/types.ts'
type Model = {
  id: string
  name?: string
  pricing?: Agent['pricing']
  architecture?: { output_modalities?: string[]; input_modalities?: string[] }
  context_length?: number
  top_provider?: { context_length?: number | null }
  // Set by our server for a model that makes pictures.
  drawing?: Shapes
}
type Named = Team & { messages?: Turn[]; labels?: Map<string, string> }
type Pool = Named & { setup?: { agent: Agent }[]; attachments?: unknown[] }
export type Range = { start: number; end: number; query: string }
// The catalogue lists families. Only a connected account can supply usable variants.
export const catalogue = [
  ['GPT', 'OpenAI', 'Product strategist', 'openai', 'chatgpt'],
  ['Claude', 'Anthropic', 'UX designer', 'anthropic', ''],
  ['Gemini', 'Google', 'Researcher', 'google', ''],
  ['Grok', 'xAI', 'Critic', 'x-ai', ''],
  ['DeepSeek', 'DeepSeek', 'Engineer', 'deepseek', ''],
  ['Llama', 'Meta', 'Editor', 'meta-llama', ''],
  ['Mistral', 'Mistral AI', 'Engineer', 'mistralai', ''],
  ['Qwen', 'Alibaba Cloud', 'Researcher', 'qwen', ''],
  ['Sonar', 'Perplexity', 'Researcher', 'perplexity', 'perplexity'],
  ['Kimi', 'Moonshot AI', 'Project manager', 'moonshotai', ''],
  ['Command', 'Cohere', 'Copywriter', 'cohere', 'cohere'],
  ['GLM', 'Z.ai', 'Critic', 'z-ai', ''],
  ['MiniMax', 'MiniMax', 'Growth lead', 'minimax', ''],
  ['Nova', 'Amazon', 'Product strategist', 'amazon', ''],
  ['Ergo', 'Amazon', 'Engineer', 'amazon', ''],
  ['Nemotron', 'NVIDIA', 'Researcher', 'nvidia', ''],
  ['Gemma', 'Google', 'Editor', 'google', ''],
  ['Phi', 'Microsoft', 'Engineer', 'microsoft', ''],
  ['Copilot', 'Microsoft', 'Project manager', 'microsoft', ''],
  ['Codex', 'OpenAI', 'Engineer', 'openai', ''],
].map(([family, provider, role, slug, alias]) => ({ family, provider, role, slug, alias }))
// No service sells Copilot as a model. The entry stays for the names in old sessions.
export const offered = catalogue.filter((x) => x.family !== 'Copilot')
const definitions = new Map(catalogue.map((x) => [x.family, x]))
export const definition = (family: string) => definitions.get(family)
/** A name Tandem gives to a model by itself, such as “GPT” or “GPT-2”. */
export const isModelName = (handle: string) => definitionNames.test(handle)
const definitionNames = new RegExp('^(' + catalogue.map((x) => x.family).join('|') + ')(-\\d+)?$', 'i')
export const all = 'all'
export const memberNames = (s: Team) => s.team.map((item) => item.handle)
export const member = (s: Team, handle?: string) => s.team.find((item) => item.handle === handle)

export const hasRole = (role?: Role) => !!(role?.name || role?.task)
const known = (role?: Role) => !!role?.step && steps.includes(role.step)
/** A role nobody has read yet, or could not read, makes something. */
export const stepOf = (role?: Role): Step => (known(role) ? role!.step! : 'make')
/** Several models work together and one of their roles has not been read yet. */
export const needsReading = (s: Team) =>
  s.team.length > 1 && s.team.some(({ handle }) => hasRole(s.roles?.[handle]) && !known(s.roles[handle]))
/** Puts the models in this order. Any it leaves out follow, in the order they had. */
export function arrange(s: Team, handles: string[]) {
  const place = (name: string) => (handles.indexOf(name) + 1 || Infinity)
  s.team = s.team.slice().sort((a, b) => place(a.handle) - place(b.handle) || 0)
  s.lead = s.team[0]?.handle || ''
}

// A handle Tandem made up: the family, with a number when it was taken. It is never shown.
const automatic = ({ handle, family }: Agent) =>
  handle.toLowerCase() === family.toLowerCase() ||
  (handle.toLowerCase().startsWith(family.slice(0, 21).toLowerCase() + '-') && /-\d+$/.test(handle))
const version = /^[a-z]?\d/i
/** What a model can be called, shortest first: "Claude", "Claude Opus", "Claude Opus 5.6". */
function callings(agent: Agent): string[] {
  const { family, handle } = agent
  if (!automatic(agent)) return [handle]
  // The name comes from the provider, and is matched after an @ and shown to other models.
  const full = (agent.name || '').replace(/[^\p{L}\p{N} ._+-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
  if (!full) return [family]
  const named = full.toLowerCase().includes(family.toLowerCase())
  const words = full.split(' ')
  const line = words.filter((word) => !version.test(word)).join(' ')
  return [
    ...(named ? [family] : []),
    ...(line && line.toLowerCase() !== family.toLowerCase() ? [line] : []),
    full,
  ]
}
/** Everyone who can be named here: the models in the session and those that wrote in it earlier. */
const everyone = ({ team, messages = [] }: Named) => {
  const agents = new Map<string, Agent>()
  for (const m of messages)
    if (m.author !== 'You' && !m.manual && m.family)
      agents.set(m.author, { handle: m.author, family: m.family, name: m.originalModel })
  // ponytail: a handle given to another model later names both. Keep the model with each turn if that shows.
  for (const agent of team) agents.set(agent.handle, agent)
  return [...agents.values()]
}
/** By handle, the shortest name that tells each model from the others in this session. */
export function labels(s: Named): Map<string, string> {
  if (s.labels) return s.labels
  const list = everyone(s).map((agent) => ({ handle: agent.handle, names: callings(agent) }))
  for (;;) {
    const count = new Map<string, number>()
    for (const { names } of list) count.set(names[0].toLowerCase(), (count.get(names[0].toLowerCase()) || 0) + 1)
    const same = list.filter(({ names }) => names.length > 1 && count.get(names[0].toLowerCase())! > 1)
    if (!same.length) break
    for (const item of same) item.names.shift()
  }
  const used = new Set<string>()
  return new Map(
    list.map(({ handle, names: [name] }) => {
      // The same model twice, such as from two accounts.
      let label = name
      for (let i = 2; used.has(label.toLowerCase()); i++) label = name + ' ' + i
      used.add(label.toLowerCase())
      return [handle, label]
    }),
  )
}
export const labelOf = (s: Named, handle: string) => labels(s).get(handle) || handle
/** The exact model, for the places where one is chosen. A name the person gave it comes first. */
export const exactName = (agent: Agent) => (automatic(agent) && agent.name) || agent.handle
/** The session as the models read it: every handle replaced by the name the person sees. */
export function relabel<T extends Session>(s: T): T {
  const names = labels(s)
  const name = (handle: string) => names.get(handle) || handle
  const turn = (m: Turn): Turn => ({
    ...m,
    author: m.author === 'You' || m.manual ? m.author : name(m.author),
    ...(m.recipients && { recipients: m.recipients.map(name) }),
    ...(m.mentioned && { mentioned: m.mentioned.map(name) }),
  })
  return {
    ...s,
    team: s.team.map((agent) => ({ ...agent, handle: name(agent.handle) })),
    roles: Object.fromEntries(Object.entries(s.roles || {}).map(([handle, job]) => [name(handle), job])),
    lead: name(s.lead),
    messages: s.messages.map(turn),
    labels: new Map([...names.values()].map((label) => [label, label])),
  }
}

export function migrate(s: Team) {
  // Legacy sessions identified their speakers by role. prepareWorkspace also
  // checks these names against this user's explicitly configured profiles.
  if (!Array.isArray(s.team))
    s.team = catalogue
      .filter(({ family }) => Object.hasOwn(s.roles || {}, family))
      .map(({ family }) => ({ family, handle: family }))
  // The order is the list's. Older sessions kept who answers first apart from it.
  arrange(s, s.lead ? [s.lead] : [])
  if (!member(s, s.target)) s.target = all
  return s
}
export function nextHandle(s: Team, family: string, suffix = '') {
  const base = (family + '-' + suffix)
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/-+/g, '-')
    .slice(0, 24)
    .replace(/-+$/, '')
  const used = new Set(memberNames(s).map((k) => k.toLowerCase()))
  let handle = base
  for (let i = 2; used.has(handle.toLowerCase()); i++) handle = base.slice(0, 21) + '-' + i
  return handle
}
export function addMember(s: Team, item: Agent, role: Role) {
  const handle = item.handle
  if (
    !/^[a-z][\w-]{0,23}$/i.test(handle) ||
    /^(you|all|assistant|user|bot|me|model|ai|human)$/i.test(handle) ||
    Object.hasOwn(Object.prototype, handle)
  )
    throw new Error('Use a short name with letters, numbers, underscores or hyphens.')
  if (s.team.some((m) => m.handle.toLowerCase() === handle.toLowerCase()))
    throw new Error('That mention is taken.')
  if (
    catalogue.some(
      (m) =>
        m.family !== item.family && [m.family.toLowerCase(), m.alias].includes(handle.toLowerCase()),
    )
  )
    throw new Error('That name belongs to another model.')
  s.team.push({ ...item })
  s.roles[handle] = { ...role }
  if (!s.lead) s.lead = handle
  s.target = all
}
export function removeMember(s: Team, handle: string) {
  s.team = s.team.filter((x) => x.handle !== handle)
  delete s.roles[handle]
  migrate(s)
}

const writes = (m: Model) =>
  !m.architecture?.output_modalities || m.architecture.output_modalities.includes('text')
export function liveModels(data: Model[]) {
  return data
    .filter(
      (m) =>
        typeof m?.id === 'string' &&
        m.id.includes('/') &&
        m.id !== 'openrouter/auto' &&
        (writes(m) || !!m.drawing) &&
        (!m.architecture?.input_modalities || m.architecture.input_modalities.includes('text')),
    )
    .map((m) => {
      const [slug, key] = m.id.split('/')
      const providerModels = catalogue.filter((x) => x.slug === slug)
      const def =
        providerModels.find(
          (x) => key.toLowerCase().includes(x.family.toLowerCase()) && x.family !== 'GPT',
        ) || providerModels[0]
      const [, maker, name = m.name || key] = m.name?.match(/^(.{1,30}?):\s(.+)/) || []
      const sizes = [m.context_length, m.top_provider?.context_length].filter((n) => !!n) as number[]
      const family = def?.family || 'AI-' + slug.replace(/[^a-z0-9]/gi, '').slice(0, 14)
      return {
        family,
        modelId: m.id,
        name,
        provider: def?.provider || maker || slug,
        role: def?.role || 'Researcher',
        pricing: m.pricing,
        vision: m.architecture?.input_modalities?.includes('image') === true,
        writes: writes(m),
        ...(m.drawing && { drawing: m.drawing }),
        // How much it reads and writes in one request, in tokens.
        ...(sizes.length && { context: Math.min(...sizes) }),
      }
    })
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** What can come before the @ of a name: anything that is not part of an email address or a link. */
export const beforeTag = '^|[^\\p{L}\\p{N}_.%+@/=]'
/** Finds each @name in a text. Names can hold spaces and dots, so the known ones are tried first, longest first. */
export const tagPattern = (names: Iterable<string>) =>
  new RegExp(
    '(' +
      beforeTag +
      ')@(' +
      [...new Set(names)]
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)
        .map((name) => escaped(name) + '|')
        .join('') +
      '[a-z0-9_][\\w-]*)(?![\\w-])',
    'giu',
  )
/** Every way to name a model here, and whom it means. A name that fits two of them means neither. */
function aliases(s: Named) {
  const found = new Map<string, string | undefined>()
  for (const agent of s.team)
    for (const name of callings(agent)) {
      const key = name.toLowerCase()
      found.set(key, found.has(key) && found.get(key) !== agent.handle ? undefined : agent.handle)
    }
  const shown = labels(s)
  for (const { handle } of s.team) found.set(labelOf({ ...s, labels: shown }, handle).toLowerCase(), handle)
  return found
}
function resolve(s: Pool, tag: string, names: Map<string, string | undefined>) {
  const k = tag.toLowerCase()
  if (k === all) return all
  if (names.has(k)) return names.get(k)
  const exact = s.team.find((x) => x.handle.toLowerCase() === k)
  if (exact) return exact.handle
  // An offline exact handle cannot fall through to a different account.
  if (s.setup?.some(({ agent }) => agent.handle.toLowerCase() === k)) return
  const matches = s.team.filter((x) => x.family.toLowerCase() === k || definition(x.family)?.alias === k)
  if (matches.length === 1) return matches[0].handle
}
// Ignore code samples when resolving recipients. Email addresses are not mentions.
const codeSample = /^```[^\n]*\n[\s\S]*?^(?:```)[^\n]*|^~~~[^\n]*\n[\s\S]*?^~~~[^\n]*|`[^`\n]*`/gm
function scanMentions(
  s: Pool,
  text: string,
  visit: (handle: string | undefined, tag: string, at: number) => boolean | void,
) {
  if (!text.includes('@')) return text
  const code = [...text.matchAll(codeSample)]
  const names = aliases(s)
  let i = 0
  return text.replace(tagPattern(names.keys()), (value, space, tag, index) => {
    const at = index + space.length
    while (i < code.length && at >= code[i].index + code[i][0].length) i++
    if (i < code.length && at >= code[i].index) return value
    return visit(resolve(s, tag, names), tag, at) ? space : value
  })
}
// ponytail: English greetings, thanks and goodbyes only. Small talk in other languages still reaches every model; add words here if that matters.
const smallTalk =
  /^(?:(?:hi|hello|hey|hiya|howdy|greetings|good (?:morning|afternoon|evening|day)|how are you(?: doing)?|how's it going|what's up|thanks|thank you|thx|ty|cheers|bye|goodbye|see you)(?: (?:there|all|everyone|again|so much|very much|a lot))?[\s!.,?]*)+$/i
export function route(s: Pool, text: string) {
  const tags = new Set<string>(),
    unknown = new Set<string>()
  const prompt = scanMentions(s, text, (handle, tag) => {
    if (!handle) {
      unknown.add(tag)
      return false
    }
    tags.add(handle)
    return true
  })
    .replace(/^[\s,:;]+/, '')
    .trim()
  // No @ reaches every selected model, in the order of the list, including follow-ups.
  // A target that names one model narrows that message. @name and @all still choose.
  // Small talk without @ or attachments goes to the first only, so "hello" gets one reply, not three.
  const everyone = tags.has(all)
  const session = memberNames(s)
  const inOrder = session.filter((name) => tags.has(name))
  const addressed = member(s, s.target)
  const keys = everyone
    ? session
    : tags.size
      ? inOrder
      : addressed
        ? [addressed.handle]
        : !s.attachments?.length && smallTalk.test(text.trim())
          ? session.slice(0, 1)
          : session
  return {
    keys,
    unknown: [...unknown],
    tags: everyone ? [all, ...inOrder] : inOrder,
    prompt: tags.size ? prompt : text.trim(),
    everyone,
  }
}
function inCode(text: string, at: number) {
  const code = [...text.matchAll(codeSample)]
  let i = 0
  while (i < code.length && at >= code[i].index! + code[i][0].length) i++
  return i < code.length && at >= code[i].index!
}
/** Each @name in a model's reply, and where it ends. An @ inside code does not count. */
export function mentions(s: Pool, text: string) {
  if (!text.includes('@')) return []
  const names = aliases(s)
  return [...text.matchAll(tagPattern(names.keys()))].flatMap((match) => {
    const at = match.index! + match[1].length
    const handle = inCode(text, at) ? undefined : resolve(s, match[2], names)
    return handle ? [{ handle, end: at + 1 + match[2].length }] : []
  })
}
// Who a model's reply calls, in the order written. @all means the session.
// A bare name and a person's name do not count.
// This does not choose the recipients of a person's message.
export function mentionedModels(s: Pool, text: string) {
  const called = mentions(s, text).map(({ handle }) => handle)
  return called.includes(all) ? memberNames(s) : [...new Set(called)]
}
export function namedModels(pool: Pool, text: string, caret?: number) {
  const handles = new Set<string>()
  const editing = caret == null ? null : mentionRange(text, caret, labels(pool).values())
  scanMentions(pool, text, (handle, tag, at) => {
    if (handle && handle !== all && at !== editing?.start) handles.add(handle)
  })
  return [...handles]
}
export function withoutMentions(s: Pool, text: string, removed: Set<string>) {
  const result = scanMentions(s, text, (handle) => !!handle && removed.has(handle))
  return result === text ? text : result.replace(/^[ ,;:]+/, '')
}
const typing = new RegExp('(' + beforeTag + ')@([^@\\n]*)$', 'u')
/** The @name being typed. It goes on past a space only while a known name still fits. */
export function mentionRange(text: string, caret: number, names: Iterable<string> = []) {
  const match = typing.exec(text.slice(0, caret))
  if (!match) return null
  const typed = match[2].toLowerCase()
  const known = [...names].map((name) => name.toLowerCase())
  // "@Claude " is finished, though "Claude Opus" also begins that way.
  if (!/^[\w-]*$/.test(typed) && (known.includes(typed.trim()) || !known.some((name) => name.startsWith(typed))))
    return null
  return {
    start: caret - match[2].length - 1,
    end: caret + text.slice(caret).match(/^[\w-]*/)![0].length,
    query: typed,
  }
}
export function candidates(s: Pool, query: string) {
  return [{ handle: all, family: '' } as Agent, ...s.team]
    .map((agent) => ({ ...agent, label: labelOf(s, agent.handle) }))
    .filter((x) =>
      [x.label, x.name, x.family, definition(x.family)?.alias].some((value) =>
        (' ' + value?.toLowerCase()).includes(' ' + query),
      ),
    )
}
export function replaceMention(text: string, range: Range, label: string) {
  const token = '@' + label + ' '
  return {
    value: text.slice(0, range.start) + token + text.slice(range.end).replace(/^ /, ''),
    caret: range.start + token.length,
  }
}
