import { referenceText } from './attachments.ts'
import { current, setAside } from './turns.ts'
import { formatOf } from './files.ts'
import { notionInPlay, notionTask } from './notion.ts'
import { safeSources, sourcesText } from './search.ts'
import type { Session, Turn, Agent, Generation } from './types.ts'
import { hasRole, labelOf, mentionedModels, relabel, stepOf } from '../src/models.ts'
/** In characters. Every included model takes this much, also in Chinese, where it is most tokens (#302). */
export const BUDGET = 120000
/** The most a connected model is given. More would often not be answered within the minute one request has. */
export const mostRead = 1_000_000
// Tandem shows LaTeX as equations (ADR-0046). Unless told so, Claude writes maths as plain text.
const maths =
  ' Tandem shows LaTeX as real equations. Write every mathematical expression in LaTeX, even a short one such as $x = 3$ inside a sentence: between single dollar signs in a sentence, and between double dollar signs on its own line for a main equation. This is only for maths: write prices, dates, plain quantities and code as usual.'
// For a model that does the whole job. One that plans, researches or reviews for another model gets `part`.
const whole =
  'When they ask you to write, make, fix or rewrite something, put the finished work in this reply. If they ask where yours is, write it now without explaining the delay. Do it yourself: do not describe what you would do, ask which style they want, or leave it to another model. When they ask for a picture, drawing, icon, logo or diagram, draw it: put one complete SVG with a viewBox in a ```svg block. Tandem shows it as a picture, so do not say that you cannot make images or explain how to open the code.'
const part =
  'When they ask for something to be written, made, fixed or rewritten, do your own part of it, as set out under Working together, and put it in this reply. Do not ask which style they want.'
export const instruction = {
  reply:
    'Reply to the message shown last. That is the person\'s latest message, unless a model\'s message follows it because that model asked you with @ or you are reviewing or continuing its work. Then answer that model, treat the person\'s message as context, and do not answer it again. If it asks you something, answer it plainly in your first sentence, before anything else, and never answer a direct question with more questions. After the answer, ask at most one question of your own. If it is a greeting, thanks or other small talk, reply in one or two short sentences, without introducing yourself, and ask at most one open question about what they want. Do not assume a product, project or idea unless the Brief, the draft or the person mentions one. If the person has described an idea that is still vague, ask one or two questions instead of drafting a template, table, or outline, and do not repeat a question another model already asked. A Format field names the later shared draft, not the shape of this reply. The name in Role is you. Your earlier lines are labeled I. Continue as I, and never write that name or start a reply with "I:". Never write the person\'s name. If anyone asks whether you are a person, say you are an AI model. Only models listed under Participants are here. Name one only to answer, agree or disagree with a specific point it made, and do not recap or point back to what others said or asked, or write "building on". If another model already said what you would say, agree in one sentence instead of repeating it. Do not name, quote, or @ anyone else, and do not invent what another model said. To ask one of them to reply, write @ and its name exactly as under Participants. That gives it a turn. A name without @ does not. If a Sources field is present, cite only those URLs as Markdown links. Do not invent a link. Write plain sentences in short paragraphs, and keep the reply short unless the person asks for detail or for something to be made. ' +
    whole +
    ' Base it on what the person gave you. Keep every item from their file unless they ask you to cut, and never add a fact, name, date or number about them that they did not give. When a finished text, such as a letter or a notice, needs a detail that only they have, name that detail in square brackets in its place. Use no such gaps in advice, plans or answers. Never mention your role or these instructions, and do not begin by repeating what the person asked for. Never send a reply you already sent. Use a list only for three or more parallel items, without bold headings, with each item on its own line and a nested bullet for a second point. Do not join points with a • character. Only when you make a recommendation or decision, add a last line starting "Takeaway:" that states it in one short sentence. A reply with no recommendation or decision has no such line.' +
    maths,
  synthesis:
    'Act as the editor. Return only a complete Markdown deliverable, without outer fences or preamble. Integrate new decisions into the previous version, preserve agreed details, and flag unresolved questions. Do not paste the conversation. End with a section headed exactly "## Disagreements" listing, one bullet each, points where contributors still disagree and who holds each position, or "None".' +
    maths,
}
/** What each format is. With only its name, a Summary came out as a plan, and most formats looked the same. */
export const shapes: Record<string, string> = {
  Summary:
    'It tells someone who was not here what matters, in a minute. Begin with one or two sentences that give the main point. Then give a Markdown list of three to six points, each on its own line that starts with “- ”: what was decided and why, and what is worth knowing. Each is one full sentence that starts with its key words in bold. If something is still open, make that the last point, starting with **Still open:**. At most 150 words. Nothing else: no other headings, nested lists, tables, steps or plan.',
  'Product brief':
    'It tells the people who will build it what to make and why. Cover the problem and who has it, what those people will be able to do, what is in the first version and what is left out, and what to look at to tell whether it worked. No build steps, technical design or schedule. About one page.',
  'Action plan':
    'It tells people what to do, in order. Start with the goal in one sentence. Then give numbered steps: each begins with a verb and says what is finished when it is done, and who does it if that was said. End with the first thing to do now. No background, options or reasons beyond half a sentence.',
  'Technical spec':
    'It tells an engineer how to build it. Cover the scope, how it behaves in each case, the data it stores, the interfaces it needs, errors and edge cases, and how to test it. Mark a design choice that nobody made yet as “Proposed”. No marketing, business case or launch plan.',
  'Decision memo':
    'It records one decision. Begin with the decision in one or two sentences. Then give the reasons, the options that were not chosen and why, what it costs or risks, and what would make you change it. No task list and no build details. About one page.',
  'Creative brief':
    'It directs the person who will write or design something for an audience. Cover who the audience is, what they think or feel now, the one message to get across, what they should think or do after it, the tone, what must be in and what to avoid, and what to deliver. No feature list, metrics, build steps or technical design.',
  'Research plan':
    'It says how to find out what is not known yet. Give the questions, what is assumed now, how each question will be answered and with whom or what data, what to record, and which result leads to which decision. No build steps or launch plan.',
  Outline:
    'It is only the skeleton of a document that is still to be written: headings, with short points under them of at most ten words each, nested where it helps. No paragraphs, full sentences or tables.',
}
/** For a kind that the person named themselves. */
const otherShape =
  'Write the finished thing itself, ready to use, not a brief, plan, summary or description of one. Give it the structure, length, voice and opening that people expect of that kind, and leave out what does not belong in it. Where it normally has a detail that nobody gave, such as a name, place, date, contact or quote, write what is missing in square brackets, like [contact email]. Do not mention this conversation or the AI models in it.'
/** The whole prompt when the person only wants the synthesis. With the full one, models wrote the document in
 * the chat as well, whatever it said about that (#286). */
const announce = (text: string) =>
  'A person in a chat asked you to write or update the synthesis, a document in a panel beside the chat. You write it right after this message, not in it. Tell them in one short sentence what you are going to put in the synthesis. Say only what they asked for, no facts, list, heading or question.\n\n<message>\n' +
  crop(text, 2000) +
  // Said before the message, Mistral answered an English one in French.
  '\n</message>\n\nReply with that one sentence only, in the language the message is written in. An English message gets an English sentence.'
/** Said last, after the conversation. Above it, the headings of the previous version won. */
function shape(
  format: string,
  was: string,
  images: boolean,
  pictures: string[],
  update: boolean,
  wanted: string,
  rewrite: boolean,
) {
  return (
    '\n\nBefore you write\n' +
    (was
      ? 'The previous draft was written as “' +
        was +
        '”. The person now wants “' +
        format +
        '”. Write it anew in that form, with a title that fits. Do not keep the headings, tables, order or length of the previous draft. Take over its facts and decisions. A name, number or detail that is in the draft and not in the conversation was added by the person by hand: keep every one of them, in the part where it fits best, even if it seems small. '
      : update
        ? // Each changed line is one the person has to review.
          'Update the previous draft. Copy each line that the new turns do not change word for word, with the same headings and order. Change, add or remove only what they change, unless the person asked for more. Use the earlier conversation only to look up what the new turns ask for. When they ask for something from it, such as all links or a list, take every item. When they do not, take nothing from it: what the draft leaves out, the person has removed on purpose. '
        : 'Write it as “' +
          format +
          '”. ' +
          (rewrite
            ? 'The previous draft may be incomplete. Where it leaves out, or calls missing, something that the person asked for in the conversation, such as the items of a list or their links, take every one from the conversation and put it in, also where the form says to be short. '
            : '')) +
    (update
      ? ''
      : (format ? (shapes[format] || otherShape) + ' ' : '') +
        'Give it a title that says what it is about, not the name of the form. Leave out a part that the conversation says nothing about, and what was discussed but has no place in this form. ') +
    'Every fact, number, date, name and tool must come from the conversation, the draft, the brief or the files. Before you send it, delete each percentage, target, threshold, deadline, day number and product name that nobody there gave, also one you meant as an example, and say that it is still open. ' +
    // Told to keep image references when there were none, models wrote links to pictures that do not exist.
    (images ? 'Keep every image of the previous draft as it is, unless the person wants it gone. ' : '') +
    (pictures.length
      ? 'The person wants the pictures below in the document. Copy each line exactly, on a line of its own, where it fits best:\n' +
        pictures.join('\n') +
        '\n'
      : '') +
    (images || pictures.length ? 'Add no other image. ' : 'Put no images or image links in it. ') +
    'The Disagreements section still comes last.' +
    // Said only above the conversation, links the person asked for were left out.
    (wanted
      ? ' The person asked for this document with the message below. Give each thing it asks for, such as links, also where the form says to be short:\n' +
        crop(wanted, 1000)
      : '')
  )
}
/** What each model asked for this message does, and what this one's part is (ADR-0054). Without roles, or
 * for a model asked alone, there is nothing to divide. */
function teamwork(session: Session, agent: Agent, asked: string[], after: Turn[], caller?: Turn) {
  const { roles, mode } = session
  const me = agent.handle
  if (mode === 'Parallel' || asked.length < 2 || !asked.includes(me)) return
  if (!asked.some((name) => hasRole(roles[name]))) return
  const replied = after.filter((m) => m.author !== 'You' && !m.error).map((m) => m.author)
  const step = stepOf(roles[me])
  const at = asked.indexOf(me)
  // A model that failed made nothing. A critic was once told to check a plan that never came.
  const working = asked.filter((name, i) => i >= at || replied.includes(name))
  const making = working.filter((name) => stepOf(roles[name]) === 'make')
  // With nobody to make it, the last one who does not only check does: a planner builds on a researcher.
  const others = working.filter((name) => stepOf(roles[name]) !== 'check')
  const makers = making.length ? making : others.length ? others.slice(-1) : working.slice(0, 1)
  const next = makers.find((name) => asked.indexOf(name) > at && !replied.includes(name))
  const made = makers.filter((name) => name !== me && replied.includes(name))
  // Site names only: the next model has to see that a claim was looked up, or it "corrects" it from memory.
  const read = (name: string) => [
    ...new Set(
      after.flatMap((m) => (m.author === name ? safeSources(m.sources) : [])).map((s) => new URL(s.url).hostname),
    ),
  ]
  const list = asked.map((name, i) => {
    const { name: title, task } = roles[name] || { name: '', task: '' }
    const state =
      name === me
        ? 'this is you'
        : replied.includes(name)
          ? 'has replied' + (read(name).length ? ', after a web search that found ' + read(name).join(', ') : '')
          : i < at
            ? 'could not reply: its part is missing, so do not write as if it were there'
            : 'comes after you'
    const part = [name + ' (' + state + ')', title, task && crop(task, 200)].filter(Boolean)
    return i + 1 + '. ' + part.join(' · ')
  })
  let mine = ''
  let shared = false
  let checks: Turn | undefined
  // Written after the message it is about. Told only above it, planners and critics did the work themselves.
  let verdict = ''
  if (caller && replied.includes(me) && stepOf(roles[caller.author]) === 'check')
    mine =
      caller.author +
      ' checked your work and sent it back. Correct what it names and give the complete corrected work, not only the changes. If a point is wrong, leave it out and say why in one sentence.'
  else if (step === 'prepare' && next) {
    shared = true
    mine =
      'Your part is only what your role covers, as far as this work needs it: the facts, limits, needs, decisions or steps it rests on, and what is not certain. ' +
      next +
      (making.length
        ? ' makes the finished work after you, so do not write any of it.'
        : ' builds on it after you, so leave the rest of the answer to ' + next + '.') +
      ' Begin with what changes the work most. Do not design a study, survey or test unless the person asked for one. Use at most five short points, with nothing about dates, deadlines or how to send it unless the person asked. ' +
      next +
      ' cannot answer for the person, so ask it nothing: name what is open and what to do about it.'
    verdict = making.length
      ? 'If this asks for something to be made, however short, ' +
        next +
        ' makes it and your reply is a note to it: begin with “For ' +
        next +
        ':” and list only the points it needs, with no draft, code or example of the result. If it is a question or small talk, just answer it.'
      : 'Give the person only your own part, not the whole answer: ' + next + ' writes that next.'
  } else if (step === 'check' && made.length) {
    shared = true
    checks = after.findLast((m) => m.author === made.at(-1) && !m.error)
    const author = made.at(-1)
    mine =
      'Your part is to check the work of ' +
      made.join(' and ') +
      ' against what the person asked for. First check that its names, terms and facts are right. Then look for anything it states that nobody said. If your role is to edit, polish or translate text, give the finished text and write no @. For any other role, do not write your own version.'
    verdict =
      'Unless your role is to edit or translate, do not rewrite this work, not even as an example. ' +
      (new Set(replied).size < replied.length
        ? 'It was already corrected once. Say in one or two sentences whether it is right now, and write no @.'
        : 'Decide whether it has a real mistake: something false, broken, invented, or asked for and missing. If it has, do not write the right version yourself, not even one line: name what to change, write no Takeaway, and put @' +
          author +
          ' alone on the last line, so that ' +
          author +
          ' does it again. If it has none, say what you think of it in one or two sentences, with no @ anywhere: an @ makes ' +
          author +
          ' redo work that is right. Something you would word differently, add or give more examples of is not a mistake.')
  } else if (step === 'prepare' && made.length)
    mine =
      'Your part is what your role covers behind the work of ' +
      made.join(' and ') +
      ': whether its names, terms and claims are right, and which facts, limits, existing standards, tools or steps it misses. Begin with the point that changes the work most, and for each one say what to do about it. If something in the work is wrong, say so and give the right one. Say what you could not confirm. Use at most five short points. Do not design a study, survey or test unless the person asked for one.'
  else if (made.length)
    mine =
      made.join(' and ') +
      ' already made something. Add what your role covers to it, and do not make the same thing again.'
  else
    mine =
      'Your part is to make the finished work, in this reply. Use what the others worked out, without repeating it. Only the person can confirm something about themselves or their work.'
  if (step !== 'check' && !caller)
    verdict +=
      ' If the request turns on a technical short form, protocol or product name, your first search is what that name is today, with the name written exactly as the person wrote it and no meaning added. These are often newer than what you learned, so do not spell one out from memory' +
      (made.length ? ', and do not trust how ' + made.at(-1) + ' spelled it out' : '') +
      '. Without a web search tool, say you could not check it.'
  // A researcher, an accountant and a critic each did their part, and nobody answered the question.
  const last = !caller && others.length > 1 && others.at(-1) === me
  const finishes = last && !made.length
  if (finishes) {
    mine =
      'Your part is the complete answer to the person, in this reply. The others gave only their own parts, and nobody answers after you. Build in what they found where it changes the answer. Only the person can confirm something about themselves or their work.'
    verdict +=
      ' Unless it is small talk, now answer the whole of the latest message, not only what your role covers. If it asks how to do something, go through everything it takes, from the first step to the last, and say what to do at each. If it asks for a decision, give it with the reasons. If it asks for a text, write all of it. Your role is the eye you do this with: let it decide what you stress and warn about, in no more than a third of the reply. This reply may be as long as that takes.'
  } else if (last)
    verdict +=
      ' Nobody adds to this after you. If the replies so far leave part of what the person asked without an answer, give that answer first, and then what your role covers.'
  if (caller && mine.startsWith(caller.author))
    verdict = 
      'Give the whole corrected work, not only what changed, and begin with the work itself. Use what the others found where it changes the work, such as something that already exists or a limit.'
  // GPT-OSS said from memory that a real integration did not exist, and the right plan was changed to match.
  const doubt =
    made.length && step !== 'make' && !caller
      ? 'Your memory is older than many products, tools and versions. Before you say that one of those does not exist, is not supported or has another name or version, search for its exact name in this reply, and say it only if a page you found shows it. If you have no web search tool or the search does not settle it, say that you could not check it, and do not send work back for it. This is not about the person: a detail about them or their work that they did not give is invented, and no search can settle it. '
      : ''
  // Every model asked something of its own, so the person got three questions and no next step.
  const manner =
    (asked.some((name) => name !== me && read(name).length)
      ? 'What another model found in a web search counts for more than what you remember: call it wrong only if a page you found says so. '
      : '') +
    'Do not make up dates or deadlines: give them only if the person asked for them or gave them. ' +
    'Write to the person as “you”' +
    (checks ? ', and call the work ' + checks.author + '’s: the person did not write it' : '') +
    '. ' +
    (at < asked.length - 1 || caller
      ? 'Do not ask the person anything and do not end with a question or an offer: where something is open, choose the sensible option and say so.'
      : 'End without a question or an offer, unless the next step cannot be taken before the person answers. For anything else that is open, say what you would do.')
  return {
    shared,
    checks,
    finishes,
    // The decision comes last: with manners after it, critics found the mistake and forgot the @.
    verdict: '\n\nBefore you reply\n' + manner + ' ' + doubt + verdict.trim(),
    text:
      '\n\nWorking together\nIf the message is only small talk or a simple question, there is no work to divide: answer it in a sentence or two, add nothing that was already said, check nobody and write no @. Otherwise these models do it together, in this order:\n' +
      list.join('\n') +
      '\n' +
      mine +
      (next || step !== 'check' ? ' Those after you get their turn without an @.' : ''),
  }
}
export function crop(s: string, n: number) {
  if (n <= 0) return ''
  if (s.length <= n) return s
  const end = Math.floor(n * 0.25)
  return s.slice(0, n - end - 3) + ' … ' + (end ? s.slice(-end) : '')
}
const wordsIn = (text: string) =>
  [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text.toLowerCase())].flatMap(
    // Without its ending, so “terminate” also finds “termination”.
    ({ segment, isWordLike }) => (isWordLike ? segment.slice(0, Math.max(4, segment.length - 3)) : []),
  )
/** The parts of a text that fit: its start and end, those that match the question, and the rest spread over the whole. */
export function excerpt(text: string, room: number, question: string) {
  if (text.length <= room) return text
  const note =
    '[Too long to give you whole. These are its start and end, the parts that best match the message and a sample of the rest, in order. “[…]” marks a gap. If the answer may be in a gap, say that you have read only parts of it.]\n'
  const parts = text.match(/[^]{1,1500}(?:\s|$)|[^]{1,1500}/g)!
  const most = Math.floor((room - note.length) / 1510)
  if (most < 3) return crop(text, room)
  const low = parts.map((part) => part.toLowerCase())
  const score = parts.map(() => 0)
  for (const word of new Set(wordsIn(question))) {
    const found = low.flatMap((part, i) => (part.includes(word) ? i : []))
    // A word that is everywhere says nothing about where to look.
    for (const i of found) score[i] += Math.log(parts.length / found.length)
  }
  const best = score.map((n, i) => ({ n, i })).filter(({ n }) => n > 0).sort((a, b) => b.n - a.n || a.i - b.i)
  // A document often says what matters first and last.
  const kept = new Set([0, parts.length - 1])
  for (const { i } of best) if (kept.size < most * 0.7) kept.add(i)
  const others = parts.flatMap((_, i) => (kept.has(i) ? [] : i))
  const left = most - kept.size
  for (let k = 0; k < left; k++) kept.add(others[Math.floor((k * others.length) / left)])
  const order = [...kept].sort((a, b) => a - b)
  return note + order.map((i, k) => (k && i !== order[k - 1] + 1 ? '\n[…]\n' : '') + parts[i]).join('')
}
export function buildPrompt(
  session: Session,
  agent: Agent,
  kind: Generation = 'reply',
  person = '',
  // For a synthesis that a message asked for, that message and the pictures it wants there.
  wanted = '',
  pictures: string[] = [],
  // How many characters this model can be given.
  budget = BUDGET,
) {
  // The name is accepted from the caller and kept out of the prompt, so a reply cannot echo it.
  void person
  if (kind === 'reply' && session.announce)
    return announce(session.messages.findLast((m) => m.author === 'You')?.text || '')
  const drawers = (session.artists || [])
    .filter((name) => name !== agent.handle)
    .map((name) => labelOf(session, name))
  // Models read the names the person sees.
  agent = { ...agent, handle: labelOf(session, agent.handle) }
  session = relabel(session)
  const everything = current(session.messages)
  const aside = setAside(everything, session.picks)
  const messages = everything.filter((m) => !aside.has(m.id))
  const { context, roles, mode } = session,
    role = roles[agent.handle] || { name: '', task: '' },
    previous = session.versions.at(-1)
  const quote = messages.find((m) => m.id === session.quoteId)
  const request = kind === 'reply' ? messages.findLast((m) => m.author === 'You') : undefined
  // One model writes the synthesis. Before the others knew, each of them said that it would (#302).
  const first = request?.synthesis && request.recipients?.find((name) => !drawers.includes(name))
  const writer = first && first !== agent.handle ? first : ''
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
  const turnText = (turn: Turn) =>
    [
      turn.text,
      ...(turn.filing && turn.author !== 'You'
        ? ['[For Notion, ' + (session.filed?.[turn.id] ? 'saved there' : 'not saved') + ']']
        : []),
      ...(turn.attachments || []).map(referenceText),
    ].join('\n')
  const attached = [...(context.files || []), ...(request?.attachments || [])].map(referenceText)
  const aboutOnly = (request?.mentioned || []).filter((name) => name !== agent.handle)
  const cited = sourcesText(safeSources(request?.sources))
  // The model turn this reply answers is shown last, after the person's message: the latest model
  // that wrote @ and this handle (in its text or takeaway, as the runner reads it), or, with no
  // quote, the previous speaker in Critique and Handoff.
  const spoken = (m: Turn) => [m.text, m.takeaway].filter(Boolean).join('\n')
  const after = request ? messages.slice(messages.indexOf(request) + 1) : []
  const model = (m?: Turn) =>
    !!m && !m.error && m !== quote && m.author !== 'You' && m.author !== agent.handle
  const caller = after.findLast(
    (m) => model(m) && mentionedModels(session, spoken(m)).includes(agent.handle),
  )
  const last = after.at(-1)
  const team =
    kind === 'reply' ? teamwork(session, agent, request?.recipients || [], after, caller) : undefined
  // Work to review is shown last too. Below the request, a reviewer checks it; above, it wrote its own.
  const peer =
    caller ||
    (!quote && team?.checks) ||
    (!quote && (mode === 'Critique' || mode === 'Handoff') && model(last) ? last : undefined)
  const rules = team?.shared ? instruction.reply.replace(whole, part) : instruction[kind]
  // The summary stands in for the older messages, because it is short. It also drops things, so a model with
  // more room gets as many of the messages themselves as fit.
  let covered = session.summary ? everything.findIndex((m) => m.id === session.summary!.through) : -1
  if (budget > BUDGET) {
    const size = (texts: string[]) => texts.reduce((n, text) => n + text.length, 0)
    let free = budget * 0.8 - size([...attached, ...everything.slice(covered + 1).map(turnText)])
    while (covered >= 0 && (free -= turnText(everything[covered]).length) > 0) covered--
  }
  const old = new Set(everything.slice(0, covered + 1).map((m) => m.id))
  const was = kind === 'synthesis' && previous ? formatOf(previous) : ''
  const reshaped = !!was && was !== context.format
  const fresh = kind === 'synthesis' ? current(session.messages.slice(previous?.at || 0)) : []
  // With nothing new, the person chose Rewrite.
  // A synthesis that holds only a picture has no text to update yet.
  const begun = !!previous && /\S/.test(previous.text.replace(/!\[[^\]\n]*\]\([^)\s]*\)/g, ''))
  const updating = begun && !reshaped && fresh.length > 0
  // A new form or a rewrite can need what the last one left out, so it starts from the whole conversation.
  const span = kind !== 'synthesis' ? messages : updating ? fresh : everything
  const form =
    kind === 'synthesis' && context.format
      ? shape(
          context.format,
          reshaped ? was : '',
          !!previous?.text.includes('!['),
          pictures,
          updating,
          wanted,
          !!previous && !updating && !reshaped,
        )
      : ''
  // A draft already holds what came before it, so it needs the summary only for newer messages.
  const summary = span.some((m) => old.has(m.id)) ? session.summary!.text : ''
  // A summary never quotes files, so a message with one stays.
  // A CV or notes put straight into a message, instead of attached.
  const pasted = (m?: Turn) => !!m && !m.live && (m.text || '').split('\n').length > 5
  const holdsFile = (m: Turn) => !!m.attachments?.some((a) => 'text' in a)
  // A synthesis reads the messages themselves, also those before the last version: a summary drops items.
  const range = (kind === 'synthesis' ? everything : span).filter(
    (m) =>
      !m.error &&
      (!old.has(m.id) || holdsFile(m) || kind === 'synthesis') &&
      !aside.has(m.id) &&
      m !== quote &&
      m !== request &&
      m !== peer,
  )
  const present = session.team.map((item) => item.handle).filter((name) => name !== agent.handle)
  const fields: [string, string, number][] = [
    [
      'Role',
      [agent.handle, role.name, role.task].filter(Boolean).join(' · ') +
        (kind !== 'reply'
          ? ''
          : team?.finishes
            ? ' This is the eye you answer with, not the subject of your answer.'
            : ' Apply this only as far as the conversation has gone.'),
      1100,
    ],
    [
      'Participants',
      kind === 'reply'
        ? mode === 'Parallel'
          ? (present.join(', ') || 'none') +
            '. Each of them got the same message and is answering it alone, right now. They cannot see your reply, so do not address them, give them tasks or wait for them.'
          : (present.join(', ') || 'none') +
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
          Parallel: 'Work independently. Give your own complete answer to the whole request.',
          'Co-create': 'Work with the other models toward one shared result.',
        }[mode] || ''),
      300,
    ],
    [
      'Format',
      kind !== 'reply'
        ? context.format
        : // A default "Product brief" on an empty session made models assume a product.
          context.brief || previous
          ? 'Later shared draft: ' + context.format + '. Do not write that document unless asked.'
          : '',
      180,
    ],
    ['Brief', context.brief, 3500],
    ['Audience', context.audience, 450],
    ['Constraints', context.constraints, 1200],
    ['Quoted turn', quote ? label(quote) + ' — ' + turnText(quote) : '', 2300],
    ['Previous draft', previous?.text || '', kind === 'synthesis' ? 10000 : 4800],
    // Sized with the other fields, but written last, after the transcript (indexes 9 and 10).
    [
      (kind === 'synthesis' ? 'What the person asked for' : 'Latest message from the person') +
        (request?.recipients?.length === 1 && request.recipients[0] === agent.handle
          ? ', addressed to you'
          : ''),
      request?.request || request?.text || wanted,
      Infinity,
    ],
    [
      peer ? 'Latest message, from ' + label(peer) + (caller ? ', addressed to you' : '') : '',
      // Takeaways are not in the transcript, so show one when only it holds the @.
      peer
        ? turnText(peer) +
          (caller?.takeaway && !mentionedModels(session, caller.text).includes(agent.handle)
            ? '\nTakeaway: ' + caller.takeaway
            : '')
        : '',
      6000,
    ],
    ...attached.map((text): [string, string, number] => [
      'Attached reference',
      text,
      Math.floor(9000 / attached.length),
    ]),
  ]
  const notion =
    kind === 'reply' && (request?.filing || notionInPlay(session))
      ? '\n\nAbout Notion\n' + notionTask(request?.filing)
      : ''
  if (cited) fields.push(['Sources', cited, 1800])
  if (kind === 'reply')
    fields.push([
      'Synthesis',
      'The synthesis is a shared document in a panel beside this chat. It is not the website Synthesia. ' +
        (previous ? 'It exists: see Previous draft.' : 'Nothing is written in it yet.') +
        (request?.synthesis === false || writer
          ? ''
          : ' Models can write it, but not inside a reply. ' +
            (request?.synthesis
              ? 'The person wants it written now.'
              : 'If the person asks what the synthesis is or what is in it, just answer: it is that document, where the useful parts of this chat are brought together. Offer to write it only when their latest message tells you to write or update the synthesis now. Then:') +
            ' Say in one or two sentences what you will put in it, do not write the document here, and put this exact text alone on the last line: "Synthesis: write". Tandem then asks you for the document. If another model already said it is writing it, leave that line out.'),
      1400,
    ])
  if (kind === 'reply')
    fields.push([
      'Today',
      new Date().toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }) +
        '. What you learned in training may be out of date. If you have a web search tool, use it for anything recent or likely to change, such as news, prices, versions, schedules or who holds a post, and for what a technical short form, protocol or product in the request means today, even when you think you know. Link the pages you used, and do not announce a search. Do not search for everyday words, for things you know well or for writing tasks. If you have no such tool, say when your answer may be out of date.',
      800,
    ])
  if (summary) fields.push(['Summary of the earlier conversation', summary, 5000])
  // Kept next to the question: told only at the top, GPT-OSS still made up results and team sizes.
  const facts =
    kind === 'reply' && (attached.length || range.some(holdsFile) || [...range, request].some(pasted))
      ? '\n\nAbout what the person gave you\nAbout the person, their work and what their files or text contain, state only what those or the person say. General knowledge is fine for advice. When you write or rewrite a CV, letter or bio, every line must come from something the person gave. Before you send it, check each line and delete what they did not say. Better means clearer words and a better order, not more content, and a short text stays short. "Handle the till" can become "Operate the till", but not "with 100% accuracy", "cash reconciliation", "POS system" or "in a fast-paced cafe". Do not add a summary, a skills list, traits or results, not even as an example, because someone may be asked about every line in an interview. Keep every job, date and school. After the finished text, ask for up to three details that would make it stronger.'
      : ''
  // What the person points at, next to the question, so a wrong or missing author is easy to notice.
  const about = aboutOnly
    .map((name) => {
      const said = messages.filter((m) => m.author === name && !m.error).slice(-2)
      const each = Math.floor(8000 / aboutOnly.length / 2)
      return (
        '\n\nAbout ' +
        name +
        '\nThe person named ' +
        name +
        ' but asked it nothing. It will not reply to this message, so do not ask it for anything. ' +
        (said.length
          ? 'Its latest messages:\n' + said.map((m) => crop(turnText(m), each)).join('\n\n')
          : 'It has written nothing in this chat.')
      )
    })
    .join('')
  const check = about
    ? '\n\nCheck who wrote it\nPeople mix up names. Before you answer, find what the person refers to. If it is in the messages above, use it. If it is not, look through the whole transcript. When someone else wrote it, do the task with it in this same reply and open with one sentence that names the real author, such as “X wrote these, not Y.” Do not ask whether to use it. When nobody in this chat wrote it, say so and ask for it: do not do the task with examples of your own. If more than one model gave something that fits, use the one the person named and mention the other in one sentence.'
    : ''
  const leave = writer
    ? '\n\nAbout the synthesis\nThe part of the message about the synthesis is done: ' +
      writer +
      ' writes it after your reply, and it will have your answer. Reply as if the person had asked only the rest. Do not mention the synthesis, the document or an update, and ask nobody to write it.'
    : ''
  // Others wrote SVG code, or said that they cannot draw, next to the picture.
  const picture =
    kind === 'reply' && drawers.length && !drawers.includes(agent.handle)
      ? '\n\nAbout the picture\n' +
        drawers.join(' and ') +
        ' makes the picture in this round, as a real image, and can read your reply if it comes first. Do not make the picture yourself in any form, such as SVG, code or text art, and do not say that you cannot. If no picture is there yet, give what it needs in a few sentences: what to show, the style, colours and any words in it. Words in it may state only what the person said: never make up a time, address, price, name, contact or web address, and ask for what is missing. If it is there, say what you think of it only as far as your role or the message asks. Answer the rest of the message as usual.'
      : ''
  // Every heading counts: with many files they pushed the end, the person's message, over the limit (#322).
  const headings = fields.reduce((n, [name, text]) => n + (text ? name.length + 3 : 0), 30)
  const free = Math.max(
    0,
    budget -
      leave.length -
      picture.length -
      rules.length -
      (team ? team.text.length + team.verdict.length : 0) -
      headings -
      facts.length -
      notion.length -
      about.length -
      check.length -
      form.length,
  )
  // The person's message stays whole. Then recent turns get a minimum, and the other fields share the rest.
  const asked = Math.min(fields[9][1].length, free)
  const reserve = Math.min(
    budget / 3,
    (free - asked) / 2,
    range.reduce((n, m) => n + turnText(m).length + 100, 0),
  )
  const room = Math.floor(free - asked - reserve)
  const want = fields.map(([, s, n], i) => (i === 9 ? 0 : Math.min(n, s.length)))
  const total = want.reduce((a, b) => a + b, 0)
  const sizes = want.map((n) => Math.floor(n * Math.min(1, room / (total || 1))))
  let extra = room - sizes.reduce((a, b) => a + b, 0)
  sizes[9] = asked
  // Share the remaining space between files before giving it to long fields.
  let pending = attached.map((_, i) => 11 + i).filter((i) => fields[i][1].length > sizes[i])
  while (extra && pending.length) {
    const share = Math.ceil(extra / pending.length)
    for (const i of pending) {
      const add = Math.min(extra, share, fields[i][1].length - sizes[i])
      sizes[i] += add
      extra -= add
    }
    pending = pending.filter((i) => fields[i][1].length > sizes[i])
  }
  for (const i of [10, 8, 4, 7, 6, 5]) {
    const add = Math.min(extra, fields[i][1].length - sizes[i])
    sizes[i] += add
    extra -= add
  }
  const question = crop(request?.request || request?.text || wanted, 1000)
  const isFile = (i: number) => i >= 11 && i < 11 + attached.length
  const block = (i: number) =>
    fields[i][1]
      ? [fields[i][0] + '\n' + (isFile(i) ? excerpt : crop)(fields[i][1], sizes[i], question)]
      : []
  // An earlier message with files. Short ones stay whole, and the long ones share what is left.
  const withFiles = (m: Turn, size: number) => {
    const said = crop(turnText({ ...m, attachments: [] }), Math.floor(size / 2))
    const files = (m.attachments || []).map(referenceText)
    let left = size - said.length - files.length
    const given = new Map<string, string>()
    files
      .toSorted((a, b) => a.length - b.length)
      .forEach((text, i) => {
        const part = excerpt(text, Math.floor(left / (files.length - i)), question)
        left -= part.length
        given.set(text, part)
      })
    return [said, ...files.map((text) => given.get(text))].join('\n')
  }
  const header =
    [rules, ...fields.flatMap((_, i) => (i === 9 || i === 10 ? [] : block(i)))].join(
      '\n\n',
    ) + (range.length ? '\n\n' + (updating ? 'Earlier conversation' : 'Transcript') + '\n' : '')
  const latest =
    facts +
    about +
    check +
    (team?.text || '') +
    [...block(9), ...block(10)].map((text) => '\n\n' + text).join('') +
    leave +
    (team?.verdict || '') +
    picture +
    notion +
    form
  const firstNew = updating ? range.find((m) => fresh.includes(m)) : undefined
  const lines: { turn: Turn; prefix: string; text: string; size: number }[] = []
  let remaining = budget - header.length - latest.length
  for (let i = range.length - 1; i >= 0 && remaining > 50; i--) {
    const m = range[i],
      prefix = (m === firstNew ? 'New turns\n' : '') + crop(label(m), 70) + ' — ',
      text = turnText(m)
    const size = Math.min(
      text.length,
      remaining - prefix.length - 2,
      // A file is still needed on later messages. Cut, models guess at the missing part.
      holdsFile(m) ? 20000 : lines.length < 6 ? 6000 : lines.length < 20 ? 1500 : 360,
    )
    if (size < Math.min(12, text.length)) break
    lines.push({ turn: m, prefix, text, size })
    remaining -= prefix.length + size + 2
  }
  // Room that is left goes to the messages that were cut, the newest first (#300).
  for (const line of lines) {
    const add = Math.min(remaining, line.text.length - line.size)
    line.size += add
    remaining -= add
  }
  const transcript = lines
    .reverse()
    .map(
      ({ turn, prefix, text, size }) =>
        prefix + (size < text.length && holdsFile(turn) ? withFiles(turn, size) : crop(text, size)),
    )
    .join('\n\n')
  return (header + transcript + latest).slice(0, budget)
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
