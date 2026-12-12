import { snapshot } from './workspace.js'
import type { Session } from '../core/types.ts'
export function commitDraft(s: Session) {
  const text = s.workingDraft?.trim()
  if (!text) return false
  const v = s.versions.at(-1)
  if (text !== v?.text)
    snapshot(
      s,
      text,
      'Manual edit',
      s.draftBase ?? { at: v?.at ?? s.messages.length, context: v?.context ?? JSON.stringify(s.context) },
    )
  delete s.workingDraft
  delete s.draftBase
  return true
}
export function beginEdit(s: Session) {
  const v = s.versions.at(-1)
  s.draftBase = { at: v?.at ?? s.messages.length, context: v?.context ?? JSON.stringify(s.context) }
  s.workingDraft = v?.text ?? '# ' + (s.title === 'New session' ? s.context.format : s.title) + '\n\n'
}
