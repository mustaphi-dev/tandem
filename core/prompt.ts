import { referenceText } from './attachments.ts'
import { safeSources, sourcesText } from './search.ts'
import type { Session, Turn, Agent, Generation } from './types.ts'
export const BUDGET = 24000
export const instruction = {
  reply:
    'Talk in the conversation and answer the latest request. If the idea is still vague and nobody has asked yet, ask one or two questions instead of drafting a template, table, or outline. When another model has already replied, add a different point instead of repeating their questions. The Format field is the later shared draft, not the shape of this reply. The name in Role is you. Your earlier lines are labeled I. Continue as I, and never write that name or start a reply with "I:". Never write the person\'s name. If anyone asks whether you are a person, say you are an AI model. Only models listed under Participants are here. When one of them has spoken, name them if you are building on or answering their point. Do not name, quote, or @ anyone else, and do not invent what another model said. To ask one of them to reply, write @Handle. That gives them a turn. A name without @ does not. If a Sources field is present, cite only those URLs as Markdown links. Do not invent a link. Put each list item on its own line, and use a nested bullet for a second point. Do not join points with a • character. End with one short line starting "Takeaway:" summarizing your recommendation.',
  synthesis:
    'Act as the editor. Return only a complete Markdown deliverable, without outer fences or preamble. Integrate new decisions into the previous version, preserve Markdown image references and agreed details, and flag unresolved questions. Do not paste the conversation. End with a section headed exactly "## Disagreements" listing, one bullet each, points where contributors still disagree and who holds each position, or "None".',
}
function crop(s: string, n: number) {
  if (n <= 0) return ''
  if (s.length <= n) return s
  const end = Math.floor(n * 0.25)
  return s.slice(0, n - end - 3) + ' … ' + (end ? s.slice(-end) : '')
}
export function buildPrompt(session: Session, agent: Agent, kind: Generation = 'reply', person = '') {
  // The name is accepted from the caller and kept out of the prompt, so a reply cannot echo it.
  void person
  const { context, roles, mode, messages } = session,
    role = roles[agent.handle] || { name: '', task: '' },
    previous = session.versions.at(-1)
  const quote = messages.find((m) => m.id === session.quoteId)
  const request = kind === 'reply' ? messages.findLast((m) => m.author === 'You') : undefined
  const label = (turn: Turn) => {
    const mine = kind === 'reply' && turn.author === agent.handle
    const who = mine ? 'I' : turn.author === 'You' && turn.by ? turn.by : turn.author
    const mark = turn.manual
      ? ' (imported)'
      : mine || turn.author === 'You' || turn.live
        ? ''
        : ' (simulated)'
    return who + mark
  }
  const turnText = (turn: Turn) => [turn.text, ...(turn.attachments || []).map(referenceText)].join('\n')
  const attached = [...(context.files || []), ...(request?.attachments || [])].map(referenceText)
  const cited = sourcesText(safeSources(request?.sources))
  const range = messages
    .slice(kind === 'synthesis' ? previous?.at || 0 : 0)
    .filter((m) => !m.error && m !== quote && m !== request)
  const present = [
    ...(session.lead && session.lead !== agent.handle ? [session.lead] : []),
    ...session.team
      .map((item) => item.handle)
      .filter((name) => name !== agent.handle && name !== session.lead),
  ]
  const fields: [string, string, number][] = [
    [
      'Role',
      [agent.handle, role.name, role.task].filter(Boolean).join(' · ') +
        (kind === 'reply' ? ' Apply this only as far as the conversation has gone.' : ''),
      1100,
    ],
    [
      'Participants',
      kind === 'reply'
        ? (present.join(', ') || 'none') +
          '. These are the only other models in this conversation. Name one when you answer their point. Do not mention a model that is not listed here unless that model has a line in the transcript.'
        : '',
      500,
    ],
    [
      'Mode',
      mode +
        ' · ' +
        ({
          Critique: 'Identify a weakness and propose a correction.',
          Handoff: 'Continue where the previous contributor left off.',
          Parallel: 'Work independently.',
          'Co-create': 'Build on prior contributions.',
        }[mode] || ''),
      300,
    ],
    [
      'Format',
      kind === 'reply'
        ? 'Later shared draft: ' + context.format + '. Do not write that document unless asked.'
        : context.format,
      180,
    ],
    ['Brief', context.brief, 3500],
    ['Audience', context.audience, 450],
    ['Constraints', context.constraints, 1200],
    ['Quoted turn', quote ? label(quote) + ' — ' + turnText(quote) : '', 2300],
    ['Previous draft', previous?.text || '', kind === 'synthesis' ? 10000 : 4800],
    ['Current request', request?.request || request?.text || '', 4500],
    ...attached.map((text): [string, string, number] => [
      'Attached reference',
      text,
      Math.floor(9000 / attached.length),
    ]),
  ]
  if (cited) fields.push(['Sources', cited, 1800])
  // Reserve a minimum for recent turns. Donate unused space to oversized source fields.
  const reserve = range.length
    ? Math.min(
        6500,
        range.reduce((n, m) => n + turnText(m).length + 100, 0),
      )
    : 0
  const room = BUDGET - instruction[kind].length - 450 - reserve
  const want = fields.map(([, s, n]) => Math.min(n, s.length))
  const total = want.reduce((a, b) => a + b, 0)
  const sizes = want.map((n) => Math.floor(n * Math.min(1, room / (total || 1))))
  let extra = room - sizes.reduce((a, b) => a + b, 0)
  // Share the remaining space between files before giving it to long fields.
  let pending = attached.map((_, i) => 10 + i).filter((i) => fields[i][1].length > sizes[i])
  while (extra && pending.length) {
    const share = Math.ceil(extra / pending.length)
    for (const i of pending) {
      const add = Math.min(extra, share, fields[i][1].length - sizes[i])
      sizes[i] += add
      extra -= add
    }
    pending = pending.filter((i) => fields[i][1].length > sizes[i])
  }
  for (const i of [9, 8, 4, 7, 6, 5]) {
    const add = Math.min(extra, fields[i][1].length - sizes[i])
    sizes[i] += add
    extra -= add
  }
  const header =
    [
      instruction[kind],
      ...fields.flatMap(([key, value], i) => (value ? [key + '\n' + crop(value, sizes[i])] : [])),
    ].join('\n\n') +
    '\n\n' +
    (kind === 'synthesis' ? 'New turns' : 'Transcript') +
    '\n'
  const lines: string[] = []
  let remaining = BUDGET - header.length
  for (let i = range.length - 1; i >= 0 && remaining > 50; i--) {
    const m = range[i],
      prefix = crop(label(m), 70) + ' — '
    const limit = Math.min(
      remaining - prefix.length - 2,
      lines.length < 2 ? 6000 : lines.length < 6 ? 1500 : 360,
    )
    if (limit < 12) break
    const line = prefix + crop(turnText(m), limit)
    lines.unshift(line)
    remaining -= line.length + 2
  }
  return (header + lines.join('\n\n')).slice(0, BUDGET)
}
export function takeaway(text: string) {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const sentence = cleaned.match(/^.{18,230}?[.!?](?:\s|$)/)?.[0] || cleaned || text.trim()
  return sentence.length <= 240 ? sentence.trim() : sentence.slice(0, 239).trimEnd() + '…'
}
export function rate(pricing?: Agent['pricing']) {
  const values = [pricing?.prompt, pricing?.completion].map((v) => (v == null ? NaN : Number(v) * 1e6))
  if (!values.every((v) => Number.isFinite(v) && v >= 0)) return 'Pricing unavailable'
  if (values.every((v) => v === 0)) return 'Free tokens'
  const [input, output] = values.map((n) => n.toLocaleString('en-US', { maximumFractionDigits: 5 }))
  return '$' + input + ' in · $' + output + ' out / 1M tokens'
}
