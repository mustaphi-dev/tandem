import { current } from '../core/turns.ts'
import { turnMarkdown } from '../core/attachments.ts'
import type { Attachment, Session, SessionDefaults, Preferences } from '../core/types.ts'
import { formats, modes, freshSession } from './workspace.js'

export const textSizes = ['Small', 'Default', 'Large'] as const
export const themes = ['Light', 'Dark', 'System'] as const
export const defaultFormats = formats.filter((f) => f !== 'Custom')

export function preferences(saved: Partial<Preferences> = {}): Preferences {
  const { mode = '', lead = '' } = saved.defaults || {}
  return {
    timestamps: typeof saved.timestamps === 'boolean' ? saved.timestamps : true,
    textSize: saved.textSize && textSizes.includes(saved.textSize) ? saved.textSize : 'Default',
    theme: saved.theme && themes.includes(saved.theme) ? saved.theme : 'System',
    defaults: {
      mode: Object.hasOwn(modes, mode) ? mode : 'Co-create',
      // Each session picks its own format in the synthesis panel. A default saved before that is ignored.
      format: 'Summary',
      lead: /^[a-z][\w-]{0,23}$/i.test(lead) ? lead : '',
    },
    pins: Array.isArray(saved.pins)
      ? saved.pins.filter((id) => typeof id === 'string' && id.length < 200).slice(0, 200)
      : [],
    helpSeen: saved.helpSeen === true,
  }
}

// Keep the starting values so changing defaults never hides a customised session.
export function applyDefaults(s: Session, defaults: SessionDefaults) {
  s.initialDefaults = { ...defaults }
  s.mode = defaults.mode
  s.context.format = defaults.format
  if (defaults.lead) s.lead = defaults.lead
  return s
}
export function newSession(defaults: SessionDefaults) {
  return applyDefaults(freshSession(), defaults)
}
/** A record for one file that belongs to no chat. */
export function fileRecord(item: Attachment, defaults: SessionDefaults, data?: string): Session {
  return {
    ...newSession(defaults),
    library: true,
    title: item.name,
    messages: [
      { id: crypto.randomUUID(), author: 'You', text: '', time: Date.now(), attachments: [item] },
    ],
    ...(data && { images: { [item.id]: data } }),
  }
}

// An untouched composer is a place to start, not a history entry.
export function accessOf(s: Session) {
  if (!s.guest) return 'owner' as const
  return s.guest.role === 'view' ? ('view' as const) : ('edit' as const)
}
export function orderedSessions(sessions: Session[]) {
  return sessions
    .filter((s) => !isUntouched(s))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updated - a.updated)
}
// Sidebar headings, in the order the sessions already have. Empty groups are left out.
export function sessionGroups(sessions: Session[], now = Date.now()) {
  const day = (back: number) => {
    const d = new Date(now)
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime()
  }
  const since: [string, number][] = [
    ['Today', day(0)],
    ['Yesterday', day(1)],
    ['Previous 7 days', day(7)],
    ['Previous 30 days', day(30)],
    ['Older', -Infinity],
  ]
  const groups = new Map<string, Session[]>()
  for (const s of sessions) {
    const label = since.find(([, start]) => s.updated >= start)?.[0] || 'Older'
    groups.set(label, [...(groups.get(label) || []), s])
  }
  return [...groups]
}
/** How the sidebar lists sessions: closed sections and the order of Recents. */
export const sorts = { updated: 'Last updated', date: 'Group by date', name: 'Name' }
export type Sort = keyof typeof sorts
export type View = { closed: string[]; sort: Sort }

export function readView(saved: string | null): View {
  try {
    const { closed, sort } = JSON.parse(saved || '{}')
    return {
      closed: Array.isArray(closed) ? closed.filter((name) => typeof name === 'string') : [],
      sort: Object.hasOwn(sorts, sort) ? sort : 'updated',
    }
  } catch {
    return { closed: [], sort: 'updated' }
  }
}
// Nothing sent or written yet. It can still hold typed text or chosen models.
export function isStarting(s: Session) {
  return (
    !s.guest &&
    s.title === 'New session' &&
    !s.messages.length &&
    !s.versions.length &&
    s.workingDraft === undefined
  )
}
// The session to show on load. An untouched one is never saved, so when this
// tab's last session isn't found the page opens on a new one, not on old work.
export function openingSession(sessions: Session[], last: string | null, defaults: SessionDefaults) {
  const found = sessions.find((s) => s.id === last) || sessions.find(isUntouched)
  if (found) return found
  const s = newSession(defaults)
  sessions.push(s)
  return s
}
export function isUntouched(s: Session) {
  return (
    !s.guest &&
    s.title === 'New session' &&
    !s.input &&
    !s.attachments?.length &&
    !s.messages.length &&
    !s.versions.length &&
    s.workingDraft === undefined &&
    !s.team.length &&
    !s.context.brief &&
    !s.context.constraints &&
    !s.context.audience &&
    // Sessions from before 'Summary' was the default started as a product brief.
    (s.initialDefaults ? [s.initialDefaults.format] : ['Summary', 'Product brief']).includes(
      s.context.format,
    ) &&
    s.mode === (s.initialDefaults?.mode ?? 'Co-create')
  )
}

// `turn` moves through the lines, so each new session opens differently.
export function greeting(display: string, hour: number, turn = 0) {
  const name = display.trim()
  const first = name.split(/\s+/)[0]
  const known =
    first &&
    !/^(local workspace|my workspace|you|guest|user)$/i.test(name) &&
    /^[\p{L}][\p{L}\p{M}'’-]{0,23}$/u.test(first)
  const who = known ? ', ' + first : ''
  const time = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  const lines = [
    'What’s on your mind' + who + '?',
    'Good ' + time + who,
    'Where should we start' + who + '?',
    'What are we working on?',
    'Ready when you are' + who,
    'What’s next' + who + '?',
    'What should we figure out?',
    'What are you curious about' + who + '?',
  ]
  return lines[turn % lines.length]
}

export function sessionMarkdown(s: Session) {
  return [
    '# ' + s.title,
    '## Shared context',
    ...Object.entries(s.context).map(([key, value]) => key + ' — ' + value),
    '## Conversation',
    ...current(s.messages).map((m) => {
      const source = m.live ? 'live' : m.manual ? 'imported' : 'simulated'
      const label = m.author === 'You' ? '' : ' (' + source + ')'
      return '### ' + m.author + label + '\n\n' + (m.error || turnMarkdown(m))
    }),
    '## Synthesis',
    '',
  ].join('\n\n')
}
