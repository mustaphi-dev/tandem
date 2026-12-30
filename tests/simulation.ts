import type { Session, Agent, Stream } from '../core/types.ts'
import { exampleReply, compact } from '../src/workspace.js'
import { takeaway } from '../core/prompt.ts'
async function* words(text: string, signal: AbortSignal) {
  for (const chunk of text.match(/[\s\S]{1,18}/g) || []) {
    signal.throwIfAborted()
    await new Promise((resolve) => setTimeout(resolve, 30))
    yield chunk
  }
}
export function sampleReply(session: Session, agent: Agent) {
  const user = session.messages.findLast((m) => m.author === 'You')
  const last = session.messages.at(-1)
  const quote = session.messages.find((m) => m.id === session.quoteId)
  const peer = last && last.author !== 'You' && session.mode !== 'Parallel' ? last : undefined
  const prompt = user?.request || user?.text || session.context.brief
  const result = exampleReply(session, agent.handle, prompt, quote, peer)
  const intro = peer
    ? 'On ' +
      peer.author +
      '’s point about “' +
      compact(peer.takeaway || peer.text, 84) +
      '”' +
      (session.mode === 'Critique' ? ', I’d test this risk first.' : ', here’s my next step.') +
      '\n\n'
    : ''
  return intro + result.text + '\n\nTakeaway: ' + result.takeaway
}
export async function* simulateSpeaker(session: Session, agent: Agent, signal: AbortSignal) {
  yield* words(sampleReply(session, agent), signal)
}
export function simulatedDraft(session: Session): Stream {
  return async function* ({ agent, signal }) {
    const v = session.versions.at(-1)
    const newTurns = session.messages.slice(v?.at || 0).filter((m) => !m.error)
    const brief =
      session.context.brief || session.messages.find((m) => m.author === 'You')?.text || session.title
    const summary = newTurns.filter((m) => m.author !== 'You').map((m) => m.takeaway || takeaway(m.text))
    const notes = newTurns.filter((m) => m.author === 'You').map((m) => takeaway(m.request || m.text))
    const body = [
      v?.text || '# ' + session.title,
      !v ? '## Objective\n' + brief : '## Revision\n' + (notes.at(-1) || brief),
      '## Recommendations\n' + (summary.join('\n\n') || notes.join('\n\n') || brief),
      '## Next step\n' + (session.roles[agent.handle]?.task || 'Ask what to do next.'),
    ].join('\n\n')
    yield* words(body, signal)
  }
}
