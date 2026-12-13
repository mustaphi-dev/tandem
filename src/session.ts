import type { Session } from '../core/types.ts'

// An untouched composer is a place to start, not a history entry.
export function isUntouched(s: Session) {
  return (
    s.title === 'New session' &&
    !s.input &&
    !s.messages.length &&
    !s.versions.length &&
    s.workingDraft === undefined &&
    !s.team.length &&
    !s.context.brief &&
    !s.context.constraints &&
    !s.context.audience &&
    s.context.format === 'Product brief' &&
    s.mode === 'Co-create'
  )
}

export function greeting(display: string, hour: number) {
  const name = display.trim()
  const first = name.split(/\s+/)[0]
  if (
    !first ||
    /^(local workspace|my workspace|you|guest|user)$/i.test(name) ||
    !/^[\p{L}][\p{L}\p{M}'’-]{0,23}$/u.test(first)
  )
    return 'What’s on your mind?'
  const time = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  return 'Good ' + time + ', ' + first
}
