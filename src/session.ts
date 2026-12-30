import { current } from '../core/turns.ts'
import { turnMarkdown } from '../core/attachments.ts'
import type { Attachment, Session, SessionDefaults, Preferences } from '../core/types.ts'
import { relabel } from './models.ts'
import { formats, modes, freshSession } from './workspace.js'

export const textSizes = ['Small', 'Default', 'Large'] as const
export const themes = ['Light', 'Dark', 'System'] as const
export const defaultFormats = formats.filter((f) => f !== 'Custom')

export function preferences(saved: Partial<Preferences> = {}): Preferences {
  const { mode = '' } = saved.defaults || {}
  return {
    timestamps: typeof saved.timestamps === 'boolean' ? saved.timestamps : true,
    textSize: saved.textSize && textSizes.includes(saved.textSize) ? saved.textSize : 'Default',
    theme: saved.theme && themes.includes(saved.theme) ? saved.theme : 'System',
    defaults: {
      mode: Object.hasOwn(modes, mode) ? mode : 'Co-create',
      // Each session picks its own format and who answers first. Defaults saved before that are ignored.
      format: 'Summary',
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
/** How the sidebar lists sessions: closed sections and the order of Recents. */
export const sorts = { updated: 'Last updated', name: 'Name' }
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

// Short lines that fit the time of day. `turn` moves through them, so each new session opens differently.
export function greeting(display: string, hour: number, turn = 0) {
  const name = display.trim()
  const first = name.split(/\s+/)[0]
  const known =
    first &&
    !/^(local workspace|my workspace|you|guest|user)$/i.test(name) &&
    /^[\p{L}][\p{L}\p{M}'’-]{0,23}$/u.test(first)
  const who = known ? ', ' + first : ''
  const late = hour < 5 || hour >= 22
  const lines = [
    'Good ' + (late || hour >= 18 ? 'evening' : hour < 12 ? 'morning' : 'afternoon') + who,
    ...(late
      ? ['Up late' + who + '?', 'Hello, night owl', 'Quiet night, big ideas']
      : hour < 12
        ? ['What’s brewing' + who + '?', 'Fresh morning, fresh ideas', 'Rise and think' + who]
        : hour < 18
          ? ['Second wind' + who + '?', 'A bright idea this afternoon?', 'Onwards' + who]
          : ['One more idea' + who + '?', 'The evening is young', 'What a day' + who]),
    'Let’s think in tandem',
  ]
  return lines[turn % lines.length]
}

export function sessionMarkdown(session: Session) {
  const s = relabel(session)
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
