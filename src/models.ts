import { steps, type Agent, type Team, type Role, type Step } from '../core/types.ts'
type Pool = Team & { setup?: { agent: Agent }[]; attachments?: unknown[] }
type Model = {
  id: string
  name?: string
  pricing?: Agent['pricing']
  architecture?: { output_modalities?: string[]; input_modalities?: string[] }
}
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
export const all = 'all'
export const memberNames = (s: Team) => s.team.map((item) => item.handle)
export const member = (s: Team, handle?: string) => s.team.find((item) => item.handle === handle)

// The steps of the preset roles. Those left out make something.
const presetSteps = new Map<string, Step>([
  ['Planner', 'plan'],
  ['Project manager', 'plan'],
  ['Product strategist', 'plan'],
  ['Researcher', 'research'],
  ['Critic', 'review'],
  ['Devil’s advocate', 'review'],
  ['Editor', 'review'],
])
export const stepOf = (role?: Role): Step =>
  role?.step && steps.includes(role.step) ? role.step : presetSteps.get(role?.name || '') || 'make'
export const hasRole = (role?: Role) => !!(role?.name || role?.task)
export const hasRoles = (s: Team) => s.team.some((agent) => hasRole(s.roles?.[agent.handle]))
// Names in the order their roles work. Those in the same step keep the order they came in.
const byStep = (s: Team, names: string[]) => {
  const place = (name: string) => steps.indexOf(stepOf(s.roles?.[name]))
  return names.slice().sort((a, b) => place(a) - place(b))
}
/** Everyone in the session, in the order they answer: by role, or with no roles, the one set to answer first. */
export const speakers = (s: Team) =>
  byStep(s, [
    ...(member(s, s.lead) ? [s.lead!] : []),
    ...memberNames(s).filter((name) => name !== s.lead),
  ])

export function migrate(s: Team) {
  // Legacy sessions identified their speakers by role. prepareWorkspace also
  // checks these names against this user's explicitly configured profiles.
  if (!Array.isArray(s.team))
    s.team = catalogue
      .filter(({ family }) => Object.hasOwn(s.roles || {}, family))
      .map(({ family }) => ({ family, handle: family }))
  if (!member(s, s.lead)) s.lead = s.team[0]?.handle || ''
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

export function liveModels(data: Model[]) {
  return data
    .filter(
      (m) =>
        typeof m?.id === 'string' &&
        m.id.includes('/') &&
        m.id !== 'openrouter/auto' &&
        (!m.architecture?.output_modalities || m.architecture.output_modalities.includes('text')) &&
        (!m.architecture?.input_modalities || m.architecture.input_modalities.includes('text')),
    )
    .map((m) => {
      const [slug, key] = m.id.split('/')
      const providerModels = catalogue.filter((x) => x.slug === slug)
      const def =
        providerModels.find(
          (x) => key.toLowerCase().includes(x.family.toLowerCase()) && x.family !== 'GPT',
        ) || providerModels[0]
      const name = (m.name || key).replace(/^.{1,30}:\s/, '')
      const family = def?.family || 'AI-' + slug.replace(/[^a-z0-9]/gi, '').slice(0, 14)
      return {
        family,
        modelId: m.id,
        name,
        provider: def?.provider || slug,
        role: def?.role || 'Researcher',
        pricing: m.pricing,
        vision: m.architecture?.input_modalities?.includes('image') === true,
      }
    })
}

const tagPattern = /(^|[\s([{,;:*])@([a-z0-9_][\w-]*)(?![\w-])/gi
function resolve(s: Pool, tag: string) {
  const k = tag.toLowerCase()
  if (k === all) return all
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
  const code = [...text.matchAll(codeSample)]
  let i = 0
  return text.replace(tagPattern, (value, space, tag, index) => {
    const at = index + space.length
    while (i < code.length && at >= code[i].index + code[i][0].length) i++
    if (i < code.length && at >= code[i].index) return value
    return visit(resolve(s, tag), tag, at) ? space : value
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
  // No @ reaches every selected model, in the order of their roles, including follow-ups.
  // A target that names one model narrows that message. @name and @all still choose.
  // Small talk without @ or attachments goes to the first only, so "hello" gets one reply, not three.
  const everyone = tags.has(all)
  const session = speakers(s)
  const addressed = member(s, s.target)
  const keys = everyone
    ? session
    : tags.size
      ? byStep(s, [...tags])
      : addressed
        ? [addressed.handle]
        : !s.attachments?.length && smallTalk.test(text.trim())
          ? session.slice(0, 1)
          : session
  return {
    keys,
    unknown: [...unknown],
    tags: byStep(s, [...tags]),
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
// @Handle in a model's reply, in the order written. @all means the session.
// A bare name, a person's name, and an @ inside code do not count.
// This does not choose the recipients of a person's message.
export function mentionedModels(s: Pool, text: string) {
  const seen = new Set<string>()
  const ordered: string[] = []
  for (const match of text.matchAll(tagPattern)) {
    const at = match.index! + match[1].length
    if (inCode(text, at)) continue
    const handle = resolve(s, match[2])
    if (handle === all) return memberNames(s)
    if (!handle || seen.has(handle)) continue
    seen.add(handle)
    ordered.push(handle)
  }
  return ordered
}
export function namedModels(pool: Pool, text: string, caret?: number) {
  const handles = new Set<string>()
  const editing = caret == null ? null : mentionRange(text, caret)
  scanMentions(pool, text, (handle, tag, at) => {
    if (handle && handle !== all && at !== editing?.start) handles.add(handle)
  })
  return [...handles]
}
export function withoutMentions(s: Pool, text: string, removed: Set<string>) {
  const result = scanMentions(s, text, (handle) => !!handle && removed.has(handle))
  return result === text ? text : result.replace(/^[ ,;:]+/, '')
}
export function mentionRange(text: string, caret: number) {
  const match = /(^|[\s([{,;:*])@([\w-]*)$/.exec(text.slice(0, caret))
  if (!match) return null
  return {
    start: caret - match[2].length - 1,
    end: caret + text.slice(caret).match(/^[\w-]*/)![0].length,
    query: match[2].toLowerCase(),
  }
}
export function candidates(s: Team, query: string) {
  return [
    { handle: all, title: 'All models', family: '' },
    ...s.team.map((x) => ({ ...x, title: s.roles[x.handle].name })),
  ].filter((x) =>
    [x.handle, x.family, definition(x.family)?.alias].some((value) =>
      value?.toLowerCase().startsWith(query),
    ),
  )
}
export function replaceMention(text: string, range: Range, handle: string) {
  const token = '@' + handle + ' '
  return {
    value: text.slice(0, range.start) + token + text.slice(range.end).replace(/^ /, ''),
    caret: range.start + token.length,
  }
}
