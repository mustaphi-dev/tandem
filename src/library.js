import {
  addMember,
  all,
  labels,
  offered,
  removeMember,
  member,
  memberNames,
  migrate,
  namedModels,
  replaceMention,
  withoutMentions,
  nextHandle,
  route,
} from './models.ts'
import { accountModels, connected, supportsImages } from './openrouter.ts'
import { builtin } from '../core/types.ts'
import { readCommand, role, roles } from './workspace.js'

// A new workspace starts with a small team and no jobs. A role is chosen later.
const starters = [
  ['GPT', 'openai/gpt-oss-120b', 'GPT-OSS 120B'],
  ['DeepSeek', 'deepseek/deepseek-v3.2', 'DeepSeek V3.2'],
  ['Mistral', 'mistralai/mistral-large-3', 'Mistral Large 3'],
]
// Shown on the homepage before sign-in, when the live model list can't be read yet.
export const starterTeam = starters.map(([handle, modelId, name]) => ({
  handle,
  family: handle,
  accountId: builtin.id,
  modelId,
  name,
}))
const blank = { name: '', task: '' }
const unasked = { GPT: 'Product strategist', DeepSeek: 'Critic', Mistral: 'Editor' }
function clearUnasked(bag) {
  for (const [handle, name] of Object.entries(unasked)) {
    const job = bag.roles?.[handle]
    if (job?.name === name && job.task === roles[name]) bag.roles[handle] = { ...blank }
  }
}
export function seedLibrary(library) {
  if (library.seeded || !connected(builtin.id)) return
  library.seeded = true
  for (const [handle, modelId] of starters) {
    const variant = accountModels(builtin.id).find((m) => m.modelId === modelId)
    if (!variant || library.team.some((a) => a.handle.toLowerCase() === handle.toLowerCase())) continue
    const { family, name, pricing } = variant
    addMember(library, { handle, family, accountId: builtin.id, modelId, name, pricing }, blank)
  }
}

const same = (a, b) => a.family === b.family && a.accountId === b.accountId && a.modelId === b.modelId
export function prepareWorkspace(db) {
  db.accounts ??= []
  for (const s of db.sessions) {
    migrate(s)
    s.target = all
  }
  // Only explicit profile saves grant access. Past speakers are historical data.
  db.library ??= { team: [], roles: {} }
  // Preserve former test roles for export without reserving their mention names.
  const { library } = db
  for (const agent of library.team) {
    if (agent.accountId) continue
    library.retired ??= []
    library.retired.push({ agent, job: library.roles[agent.handle] })
    removeMember(library, agent.handle)
  }
  clearUnasked(library)
  for (const session of db.sessions) clearUnasked(session)
  for (const session of db.sessions) reconcileSession(session, library)
}

// A live profile needs both its own account and the exact saved variant.
export function profileStatus(agent) {
  if (!agent.accountId || !agent.modelId) return 'unavailable'
  if (!connected(agent.accountId)) return 'signin'
  return accountModels(agent.accountId).some((m) => m.modelId === agent.modelId)
    ? 'ready'
    : 'unavailable'
}
export function isReady(agent, library) {
  if (!agent) return false
  // Everyone has the included models, so they also work in sessions shared by others.
  if (agent.accountId === builtin.id) return profileStatus(agent) === 'ready'
  const saved = member(library, agent.handle)
  return !!saved && same(agent, saved) && profileStatus(saved) === 'ready'
}

// Every model of every connected account, included ones first. Each says which account it runs on.
export const connectedModels = (accounts) =>
  accounts
    .filter((a) => connected(a.id))
    .flatMap((a) => accountModels(a.id).map((m) => ({ ...m, accountId: a.id })))

/** Saves a model to the person's models under a free name, with no role. Returns the name. */
export function keepModel(library, s, { family, accountId, modelId, name, pricing }) {
  const handle = nextHandle({ team: [...library.team, ...s.team] }, family)
  addMember(library, { handle, family, accountId, modelId, name, pricing }, blank)
  return handle
}

// Never turn a historic participant or catalogue entry into a selectable profile.
export function availableModels(session, library) {
  const pool = { team: [], roles: {}, setup: [], labels: new Map(), start: library.start || [] }
  const active = new Set()
  for (const agent of session.team) {
    if (!isReady(agent, library)) continue
    active.add(agent.handle)
    pool.team.push(agent)
    pool.roles[agent.handle] = session.roles[agent.handle]
  }
  for (const agent of library.team) {
    if (!agent.accountId || active.has(agent.handle)) continue
    const status = profileStatus(agent)
    if (status !== 'ready') {
      pool.setup.push({ agent, status })
      continue
    }
    pool.team.push(agent)
    pool.roles[agent.handle] = library.roles[agent.handle]
  }
  // Names in this session stay as they are shown there. A saved model that is not in it gets one that
  // tells it from the rest, so choosing it in the @ list says which one joins.
  const saved = pool.setup.map(({ agent }) => agent)
  pool.labels = new Map([...labels({ team: [...pool.team, ...saved] }), ...labels(session)])
  const configured = new Set(library.team.filter((a) => a.accountId).map((a) => a.family))
  for (const { family } of offered) {
    if (!configured.has(family))
      pool.setup.push({ agent: { family, handle: family }, status: 'configure' })
  }
  return pool
}

// Access changes leave past messages and unsent mentions intact. Reconnecting
// an account alone must never add it back to the recipients of a paid round.
export function reconcileSession(s, library) {
  const ready = s.team.filter((agent) => isReady(agent, library))
  const changed = ready.length !== s.team.length
  if (changed)
    selectModels(
      s,
      { team: ready, roles: s.roles },
      ready.map((a) => a.handle),
      { keepDraft: true },
    )
  for (const [handle, entry] of Object.entries(s.inactive || {})) {
    const saved = member(library, handle)
    if (saved && same(saved, entry.agent)) continue
    s.inactive = { ...s.inactive }
    delete s.inactive[handle]
  }
  return changed
}

// Keep previous roles private to this session when a checkmark is toggled off.
export function selectModels(s, pool, handles, { keepDraft = false } = {}) {
  const chosen = new Set(handles),
    roles = {},
    team = [],
    inactive = { ...s.inactive }
  for (const handle of chosen) {
    const agent = member(pool, handle)
    if (!agent || profileStatus(agent) !== 'ready')
      throw new Error('Model unavailable. Check Integrations.')
    const old = inactive[handle]
    const job = old && same(old.agent, agent) ? old.job : pool.roles[handle]
    team.push({ ...agent })
    roles[handle] = { ...job }
    delete inactive[handle]
  }
  const removed = new Set()
  for (const agent of s.team) {
    if (chosen.has(agent.handle)) continue
    removed.add(agent.handle)
    inactive[agent.handle] = { agent, job: s.roles[agent.handle] }
  }
  if (!keepDraft && removed.size) s.input = withoutMentions(s, s.input, removed)
  // Those already here keep their places, and new ones join at the end.
  const place = ({ handle }) => memberNames(s).indexOf(handle) + 1 || Infinity
  team.sort((a, b) => place(a) - place(b) || 0)
  Object.assign(s, { team, roles, inactive, lead: team[0]?.handle || '', target: all })
}

export function selectConfigured(s, library, { handle, mention }) {
  selectModels(s, availableModels(s, library), [...memberNames(s), handle])
  if (mention && s.input === mention.draft)
    s.input = replaceMention(s.input, mention, labels(s).get(handle)).value
}

/**
 * The session's models or, before any is chosen, the ones its first message goes to. Those are the
 * models chosen last, in any session, or the first saved one. A message that asks everyone or picks a way
 * of working that needs several gets up to three.
 */
export function sessionNames(s, pool) {
  if (s.team.length) return memberNames(s)
  const { mode, command, body } = readCommand(s.input, s.mode)
  const several =
    command || mode !== 'Co-create' || route({ ...s, team: pool.team, setup: pool.setup }, body).everyone
  const names = (pool.start || []).filter((name) => member(pool, name))
  if (several) return names.length > 1 ? names : [...new Set([...names, ...memberNames(pool)])].slice(0, 3)
  const photo = s.attachments?.some((item) => item.kind === 'image')
  const reader = photo && !names.some((name) => supportsImages(member(pool, name))) && pool.team.find(supportsImages)
  if (reader) return [reader.handle]
  return names.length ? names : memberNames(pool).slice(0, 1)
}
export function attachNamed(s, pool, caret) {
  const additions = namedModels(pool, s.input, caret).filter((name) => !member(s, name))
  if (!additions.length) return false
  selectModels(s, pool, [...memberNames(s), ...additions])
  return true
}
export function manualSession(s, library, handle) {
  const copy = { ...s }
  reconcileSession(copy, library)
  if (member(copy, handle)) return copy
  selectModels(copy, availableModels(copy, library), [...memberNames(copy), handle])
  return copy
}
