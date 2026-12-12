import {
  addMember,
  all,
  catalogue,
  definition,
  member,
  memberNames,
  migrate,
  namedModels,
  nextHandle,
  replaceMention,
  withoutMentions,
} from './models.ts'
import { role } from './workspace.js'
import { accountModels, connected } from './openrouter.ts'

const key = (name) => name.toLowerCase()
const same = (a, b) => a.family === b.family && a.accountId === b.accountId && a.modelId === b.modelId
const defaultRole = (a) => role(definition(a.family)?.role || 'Researcher')

export function prepareWorkspace(db) {
  db.accounts ??= []
  for (const s of db.sessions) {
    migrate(s)
    s.target = all
  }
  if (!db.library) migrateLibrary(db)
  for (const session of db.sessions) reconcileSession(session, db.library)
}

function migrateLibrary(db) {
  const library = (db.library = { team: [], roles: {} })
  for (const session of db.sessions) {
    for (const agent of session.team) {
      const found = library.team.find((a) => key(a.handle) === key(agent.handle))
      if (found && same(agent, found)) continue
      const handle = found ? nextHandle(library, agent.handle) : agent.handle
      // Session-specific instructions belong only to their original session.
      addMember(library, { ...agent, handle }, defaultRole(agent))
    }
  }
}

// A live profile needs both its own account and the exact saved variant.
export function profileStatus(agent) {
  if (!agent.accountId) return !agent.modelId && definition(agent.family) ? 'ready' : 'unavailable'
  if (!connected(agent.accountId)) return 'signin'
  return accountModels(agent.accountId).some((m) => m.modelId === agent.modelId) ? 'ready' : 'unavailable'
}
export function isReady(agent, library) {
  if (!agent) return false
  const saved = member(library, agent.handle)
  return !!saved && same(agent, saved) && profileStatus(saved) === 'ready'
}

// Never turn a historic participant or catalogue entry into a selectable profile.
export function availableModels(session, library) {
  const pool = { team: [], roles: {}, setup: [] }
  const active = new Set()
  for (const agent of session.team) {
    if (!isReady(agent, library)) continue
    active.add(agent.handle)
    pool.team.push(agent)
    pool.roles[agent.handle] = session.roles[agent.handle]
  }
  for (const agent of library.team) {
    if (active.has(agent.handle)) continue
    const status = profileStatus(agent)
    if (status !== 'ready') {
      pool.setup.push({ agent, status })
      continue
    }
    pool.team.push(agent)
    pool.roles[agent.handle] = library.roles[agent.handle]
  }
  const configured = new Set(library.team.map((a) => a.family))
  for (const { family } of catalogue) {
    if (!configured.has(family)) pool.setup.push({ agent: { family, handle: family }, status: 'configure' })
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
  const lead = chosen.has(s.lead) ? s.lead : team[0]?.handle || ''
  Object.assign(s, { team, roles, inactive, lead, target: all })
}

export function selectConfigured(s, library, { handle, mention }) {
  selectModels(s, availableModels(s, library), [...memberNames(s), handle])
  if (mention && s.input === mention.draft) s.input = replaceMention(s.input, mention, handle).value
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
