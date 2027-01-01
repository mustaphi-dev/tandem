import { imageInputs, maxPhotos, picturesLately } from './attachments.ts'
import { contextCopy, nextVersion } from './files.ts'
import { placeImages } from './images.ts'
import { markMissingLinks, type FindMissing } from './links.ts'
import { splitDisagreements } from './review.ts'
import { buildPrompt, takeaway } from './prompt.ts'
import type { Agent, Attachment, Session, Source, Stream, Turn, Version } from './types.ts'
import { hasRole, labelOf, member, mentionedModels, mentions, route, stepOf } from '../src/models.ts'
// searching: the query a model is searching for, until its next text arrives.
export type Step = {
  agent: Agent
  index: number
  text: string
  searching?: string
  sources?: Source[]
  // How many pictures are being made.
  drawing?: number
  done?: Turn
}
// Without a picture, the text says why there is none.
export type Drawn = { pictures?: { item: Attachment; data: string }[]; text: string }
export type Runner = {
  live: Stream
  simulate?: (session: Session, agent: Agent, signal: AbortSignal) => AsyncIterable<string>
  signal: AbortSignal
  onStep?: (event: Step) => void
  // One reply is being tried again, so @names in it call nobody.
  solo?: boolean
  person?: string
  missing?: FindMissing
  // Makes pictures, or returns nothing when this model should write instead.
  draw?: (
    session: Session,
    agent: Agent,
    signal: AbortSignal,
    show: (count: number) => void,
  ) => Promise<Drawn | undefined>
  sees?: (agent: Agent) => boolean
  /** How many characters a model can be given. */
  reads?: (agent: Agent, session: Session) => number
}
// A model's last line when it is asked for the synthesis. It is a signal to Tandem, not part of the reply.
const offer = /(?:^|\s)[*_]*Synthesis[*_]*\s*:[*_\s]*write[*_.]*\s*(?=\n|$)/i
const offering = /(?:^|\s)[*_]*Synthesis[*_]*\s*:[*_\s]*(?:w(?:r(?:it?)?)?)?$/i
// What some models write around a tool call: their thinking, a cut-off call, or a link in 【】.
const site = (url: string) => url.split('/')[2].replace(/^www\./, '')
export const tidy = (text: string) =>
  text
    .replace(/^\s*<think(?:ing)?>[\s\S]*?(?:<\/think(?:ing)?>|(?![\s\S]))/gim, '')
    .replace(/<[｜|]DSML[｜|][^\n]*/g, '')
    .replace(/【(https?:\/\/[^\s】]+)[^】]*】/g, (_, url: string) => ` ([${site(url)}](${url}))`)
    .replace(/【[^】\n]*(?:】|(?![\s\S]))/g, '')
const visible = (text: string) => tidy(text).replace(offer, '').replace(offering, '')
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'The model did not reply.'
export function recipients(session: Session, text: string) {
  const result = route(session, text)
  if (result.unknown.length || !result.keys.length || (!result.prompt && !session.attachments?.length))
    throw new Error('Choose a model and write a message.')
  return result.keys.map((name) => {
    const agent = member(session, name)
    if (!agent) throw new Error('Model unavailable.')
    return agent
  })
}
// The caller appends the user message first. Never read a mutable UI session
// after a request starts. Only completed contributions feed subsequent steps.
export async function runRound(session: Session, agents: Agent[], options: Runner) {
  const { signal, onStep } = options
  const context = structuredClone(session)
  // Named by the person but not asked, so a reply that repeats the name does not call them either.
  const quiet = context.messages.findLast((m) => m.author === 'You')?.mentioned || []
  const reviews = (name: string) => hasRole(context.roles[name]) && stepOf(context.roles[name]) === 'check'
  async function step(agent: Agent, index: number, addressedBy?: Turn) {
    if (signal.aborted) return
    const view = { ...context, messages: context.messages.slice() }
    let text = ''
    // Every link this reply was given, once each. AWS requires them shown with the reply (ADR 0010).
    let sources: Source[] = []
    let searching: string | undefined
    const turn: Turn = {
      id: crypto.randomUUID(),
      author: agent.handle,
      family: agent.family,
      role: view.roles[agent.handle]?.name || undefined,
      live: !!agent.accountId,
      originalModel: agent.name,
      time: Date.now(),
      text: '',
    }
    const quote = view.messages.find((m) => m.id === view.quoteId)
    const previous = view.messages.at(-1)
    const peer = previous?.author !== 'You' ? previous : undefined
    if (addressedBy) {
      turn.replyTo = addressedBy.id
      turn.note = 'Replying to ' + addressedBy.author
    } else if (quote) {
      turn.replyTo = quote.id
      turn.note =
        (/critique|review|challenge/i.test(
          view.messages.findLast((m) => m.author === 'You')?.request || '',
        )
          ? 'Reviewing '
          : 'Replying to ') + quote.author
    } else if (
      view.mode === 'Parallel' &&
      // One model asked again in a round of several is still one of them.
      (agents.length > 1 || view.messages.findLast((m) => m.author === 'You')?.parallel)
    )
      turn.note = 'Independent take'
    else if (peer && view.mode === 'Critique') {
      turn.replyTo = peer.id
      turn.note = 'Reviewing ' + peer.author
    } else if (peer && view.mode === 'Handoff') {
      turn.replyTo = peer.id
      turn.note = 'Continuing ' + peer.author + '’s work'
    }
    const finish = () => {
      turn.time = Date.now()
      if (!turn.error && context.mode !== 'Parallel') context.messages.push(turn)
      onStep?.({ agent, index, text: turn.text, done: turn })
      return turn
    }
    onStep?.({ agent, index, text })
    try {
      if (!agent.accountId && !options.simulate) throw new Error('Connect a model in Integrations.')
      // Without a way to draw there is nothing to wait for, so models side by side start in order.
      const drawn =
        agent.accountId && options.draw
          ? await options.draw(view, agent, signal, (drawing) => onStep?.({ agent, index, text, drawing }))
          : undefined
      if (signal.aborted) return
      if (drawn) {
        turn.text = drawn.text
        if (drawn.pictures) {
          turn.attachments = drawn.pictures.map(({ item }) => item)
          context.images = {
            ...context.images,
            ...Object.fromEntries(drawn.pictures.map(({ item, data }) => [item.id, data])),
          }
        }
        return finish()
      }
      const asked = view.messages.findLast((m) => m.author === 'You')
      const images = [
        ...(imageInputs(view, asked) || []),
        ...(options.sees?.(agent) ? picturesLately(view) : []),
      ].slice(0, maxPhotos)
      const stream = agent.accountId
        ? options.live({
            agent,
            prompt: buildPrompt(view, agent, 'reply', options.person, '', [], options.reads?.(agent, view)),
            kind: 'reply',
            signal,
            check:
              view.mode !== 'Parallel' &&
              reviews(agent.handle) &&
              view.messages
                .slice(view.messages.findLastIndex((m) => m.author === 'You') + 1)
                .some((m) => !m.error && m.author !== agent.handle),
            images: images.length ? images : undefined,
            onEvent: (event) => {
              if (signal.aborted) return
              if ('text' in event) text = event.text
              else if ('search' in event) searching = event.search
              else {
                // A new array each time, so every step keeps the links it was sent with.
                sources = sources.slice()
                for (const item of event.sources)
                  if (!sources.some((known) => known.url === item.url)) sources.push(item)
              }
              onStep?.({ agent, index, text: visible(text), searching, sources })
            },
          })
        : options.simulate!(view, agent, signal)
      for await (const delta of stream) {
        if (signal.aborted) return
        text += delta
        searching = undefined
        onStep?.({ agent, index, text: visible(text), sources })
      }
      if (signal.aborted) return
      text = await markMissingLinks(tidy(text), view, options.missing)
      if (signal.aborted) return
      const filing = view.messages.findLast((m) => m.author === 'You')?.filing
      if (filing && filing.kind !== 'change') {
        turn.filing = filing
        text = text.trim().replace(/^```(?:markdown|md)?[ \t]*\n([\s\S]*)\n```$/i, '$1')
      }
      if (offer.test(text)) {
        turn.synthesis = true
        text = text.replace(offer, '').trim() || 'I’ll write the synthesis now.'
      }
      const match = /\n+\s*(?:\*\*)?Takeaway\s*:(?:\*\*)?\s*(.*)\s*$/i.exec(text)
      turn.text = (match ? text.slice(0, match.index) : text).trim()
      if (!turn.text) throw new Error('No text returned.')
      // An empty or "none" Takeaway line is dropped; the reply's first sentence stands in.
      const note = match?.[1].replace(/[*_.\s]/g, '')
      turn.takeaway = takeaway(note && !/^none$/i.test(note) ? match![1] : turn.text)
    } catch (error) {
      if (signal.aborted) return
      turn.error = errorText(error)
      turn.text = text.trim()
    }
    if (sources.length) turn.sources = sources
    return finish()
  }
  if (context.mode === 'Parallel') return Promise.all(agents.map((agent, index) => step(agent, index)))
  const queue = agents.slice()
  const called = new Set(queue.map((agent) => agent.handle))
  const from = new Map<string, Turn>()
  const turns: (Turn | undefined)[] = []
  let fixed = false
  for (let i = 0; i < queue.length; i++) {
    if (signal.aborted) break
    const turn = await step(queue[i], i, from.get(queue[i].handle))
    turns.push(turn)
    // @Handle in a reply gives that model one turn. A bare name does not.
    if (!turn?.text || turn.error || options.solo) continue
    const spoken = [turn.text, turn.takeaway].filter(Boolean).join('\n')
    for (const name of mentionedModels(context, spoken)) {
      const extra = member(context, name)
      if (!extra || quiet.includes(name)) continue
      // A review can send work back to the model that wrote it, once for each message. The correction
      // comes next, so a second reviewer reads it and not the first attempt.
      if (called.has(name)) {
        const wrote = turns.some((t) => t && !t.error && t.author === name)
        // The @ has to end the review: “@GPT did this well” sends nothing back. Links may follow it.
        const at = mentions(context, turn.text).findLast(({ handle }) => handle === name)
        const back =
          !!at &&
          !turn.text
            .slice(at.end)
            .replace(/\bsources?\b[*_]*:[\s\S]*/i, '')
            .replace(/\[[^\]]*\](?:\([^)]*\))?|https:\/\/\S+/g, '')
            .replace(/[\s*_.!:()-]/g, '')
        if (fixed || !wrote || !back || !reviews(turn.author) || reviews(name)) continue
        fixed = true
        from.set(name, turn)
        queue.splice(i + 1, 0, extra)
        continue
      }
      called.add(name)
      from.set(name, turn)
      queue.push(extra)
    }
  }
  return turns
}
export async function synthesize(
  session: Session,
  agent: Agent,
  stream: Stream,
  signal: AbortSignal,
  onText?: (text: string) => void,
  wanted?: string,
  missing?: FindMissing,
  pictures: string[] = [],
  reads?: Runner['reads'],
): Promise<Version> {
  const previous = session.versions.at(-1)
  const base = {
    at: session.messages.length,
    context: contextCopy(session.context),
    number: nextVersion(session),
    cover: previous?.cover ?? !!session.cover,
  }
  let text = ''
  for await (const chunk of stream({
    kind: 'synthesis',
    agent,
    prompt: buildPrompt(session, agent, 'synthesis', '', wanted, pictures, reads?.(agent, session)),
    signal,
    onEvent: (event) => {
      if ('text' in event) text = event.text
    },
  })) {
    signal.throwIfAborted()
    text += chunk
    onText?.(text)
  }
  signal.throwIfAborted()
  text = text
    .trim()
    .replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, '$1')
    .trim()
  text = await markMissingLinks(text, session, missing)
  signal.throwIfAborted()
  const { text: body, disagreements } = splitDisagreements(text)
  if (!body) throw new Error('The editor returned an empty draft.')
  return {
    ...base,
    text: placeImages(body, pictures, previous?.text),
    disagreements,
    time: Date.now(),
    tag: 'Synthesis · ' + labelOf(session, agent.handle) + (agent.accountId ? '' : ' · Simulated'),
  }
}
