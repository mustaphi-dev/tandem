import type { Turn } from './types.ts'

// Saved messages are only ever added (ADR-0022). A retried reply or an edited message is a new turn that
// lists the turns it `replaces`. This returns the conversation as it stands: replaced turns left out,
// and the new turn where the old one was. A turn can only replace earlier ones.
export function current<T extends Pick<Turn, 'id' | 'replaces'>>(messages: T[]): T[] {
  if (!messages.some((m) => m.replaces?.length)) return messages
  const index = new Map(messages.map((m, i) => [m.id, i]))
  const hidden = new Set<number>()
  const place: number[] = []
  messages.forEach((m, i) => {
    const old = (m.replaces || []).map((id) => index.get(id) ?? i).filter((at) => at < i)
    old.forEach((at) => hidden.add(at))
    place.push(Math.min(i, ...old.map((at) => place[at])))
  })
  return messages
    .map((turn, i) => ({ turn, i }))
    .filter(({ i }) => !hidden.has(i))
    .sort((a, b) => place[a.i] - place[b.i])
    .map(({ turn }) => turn)
}
// The latest message from a person and the replies to it.
export function latestRound(messages: Turn[]) {
  const now = current(messages)
  return now.slice(
    Math.max(
      0,
      now.findLastIndex((m) => m.author === 'You'),
    ),
  )
}
