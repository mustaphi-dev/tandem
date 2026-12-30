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
// Replies left out because the person chose another answer to the same message. A choice whose reply is
// gone counts for nothing.
export function setAside(messages: Turn[], picks: Record<string, string> = {}) {
  const out = new Set<string>()
  let round: Turn[] = []
  const close = (asked?: Turn) => {
    const pick = asked && picks[asked.id]
    if (pick && round.some((m) => m.id === pick)) for (const m of round) if (m.id !== pick) out.add(m.id)
    round = []
  }
  let asked: Turn | undefined
  for (const m of messages) {
    if (m.author !== 'You') round.push(m)
    else {
      close(asked)
      asked = m
    }
  }
  close(asked)
  return out
}
// Replies whose author wrote them again in the same round, after a review sent them back.
export function corrected(messages: Pick<Turn, 'id' | 'author' | 'replyTo' | 'error'>[]) {
  const out = new Set<string>()
  let round: typeof messages = []
  for (const m of messages) {
    if (m.author === 'You') round = []
    const review = m.error ? -1 : round.findIndex((r) => r.id === m.replyTo && r.author !== m.author)
    for (const r of round.slice(0, Math.max(0, review))) if (r.author === m.author && !r.error) out.add(r.id)
    if (m.author !== 'You') round.push(m)
  }
  return out
}
