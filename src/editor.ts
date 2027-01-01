import { savedCover, pruneImages } from '../core/images.ts'
import { contextCopy, sameContext } from '../core/files.ts'
import { consolidate, dirty, snapshot } from './workspace.js'
import type { Session } from '../core/types.ts'
const combined = 'Combined takeaways'

export function hasSource(s: Session) {
  return s.messages.length > 0 || !!s.context.brief.trim()
}

export function synthesisState(s: Session) {
  if (s.workingDraft !== undefined) return 'editing'
  if (s.proposal) return 'reviewing'
  if (!s.versions.length) return hasSource(s) ? 'create' : 'empty'
  if (!dirty(s)) return 'current'
  const last = s.versions.at(-1)!
  if (sameContext(last.context, s.context) && consolidate(s).trim() === last.text) return 'current'
  return 'update'
}

// Adds takeaways that arrived after the saved draft. The previous wording stays.
export function combineTakeaways(s: Session) {
  const state = synthesisState(s)
  if (state === 'editing' || state === 'reviewing' || state === 'empty' || state === 'current')
    return false
  const versions = s.versions
  let end = versions.length
  // Consecutive brief-only updates replace the last generated brief in the new
  // version. Never step past a manual edit, model draft, or new conversation.
  if (!sameContext(versions.at(-1)?.context, s.context)) {
    while (
      end > 1 &&
      versions[end - 1].tag === combined &&
      versions[end - 1].at === versions[end - 2].at
    )
      end--
  }
  const source = end === versions.length ? s : { ...s, versions: versions.slice(0, end) }
  const text = consolidate(source).trim()
  if (!text || text === versions.at(-1)?.text) return false
  snapshot(s, text, combined)
  return true
}

export function commitDraft(s: Session) {
  const text = s.workingDraft?.trim()
  if (!text) return false
  const v = s.versions.at(-1)
  const cover = s.draftCover ?? savedCover(s)
  if (text !== v?.text || cover !== savedCover(s))
    snapshot(s, text, 'Manual edit', {
      ...(s.draftBase ?? {
        at: v?.at ?? s.messages.length,
        context: v?.context ?? s.context,
      }),
      cover,
    })
  discardDraft(s)
  return true
}
export function discardDraft(s: Session) {
  delete s.workingDraft
  delete s.draftBase
  delete s.draftCover
  pruneImages(s)
}
export function beginEdit(s: Session) {
  const v = s.versions.at(-1)
  s.draftCover = savedCover(s)
  s.draftBase = { at: v?.at ?? s.messages.length, context: contextCopy(v?.context ?? s.context) }
  s.workingDraft = v?.text ?? '# ' + (s.title === 'New session' ? s.context.format : s.title) + '\n\n'
}
