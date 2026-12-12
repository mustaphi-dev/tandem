import { runRound, recipients } from '../core/runner.ts'
import { sampleReply } from '../core/simulation.ts'
import { route } from '../src/models.ts'
import { add } from '../src/workspace.js'

// Use the same runner and reply templates as the UI, without the animation delay.
export async function sample(s, prompt, quote) {
  const view = structuredClone(s)
  view.quoteId = quote?.id
  const request = route(view, prompt).prompt
  if (view.messages.at(-1)?.text !== prompt) add(view, 'You', prompt, { request })
  return runRound(view, recipients(view, prompt), {
    signal: new AbortController().signal,
    simulate: async function* (session, agent) {
      yield sampleReply(session, agent)
    },
  })
}
