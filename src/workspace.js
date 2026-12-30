import { nextVersion } from '../core/files.ts'
import { current, setAside } from '../core/turns.ts'
import { takeaway } from '../core/prompt.ts'
import { memberNames, all } from './models.ts'
export const id = () => crypto.randomUUID()
export const compact = (txt, n = 90) => {
  const t = String(txt).replace(/\s+/g, ' ').replace(/\*\*/g, '').trim()
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t
}
export const modes = {
  'Co-create': ['Workflow', 'Propose an idea, build on it and refine it together.'],
  Parallel: ['Split', 'Explore the brief from independent perspectives.'],
  Critique: ['ScanEye', 'Draft a proposal, challenge it and address the main risk.'],
  Handoff: ['GitMerge', 'Pass each contribution to the next model.'],
}
const commandNames = {
  cocreate: 'Co-create',
  create: 'Co-create',
  together: 'Co-create',
  parallel: 'Parallel',
  split: 'Parallel',
  critique: 'Critique',
  review: 'Critique',
  handoff: 'Handoff',
  hand: 'Handoff',
}
const commandKey = (word) =>
  String(word)
    .toLowerCase()
    .replace(/[^a-z]/g, '')
export function commandMode(word) {
  return commandNames[commandKey(word)] || ''
}
// A leading /command applies to that message. Anything else keeps the session default.
export function readCommand(text, fallback = 'Co-create') {
  const match = /^\s*\/([^\s]+)(?:\s+([\s\S]*))?$/.exec(String(text))
  const mode = match && commandMode(match[1])
  if (!mode) return { mode: fallback, body: String(text).trim(), command: false }
  return { mode, body: (match[2] || '').trim(), command: true }
}
export function commandRange(text, caret) {
  const lead = /^\s*\//.exec(text)
  if (!lead || caret < lead[0].length - 1) return null
  const start = lead[0].length - 1
  const word = /^[^\s]*/.exec(text.slice(start + 1))[0]
  const end = start + 1 + word.length
  if (caret > end) return null
  return { start, end, query: commandKey(word) }
}
// A prefix of the mode's own name ranks above a prefix of an alias: /cr is Critique, not create.
export function commandChoices(query) {
  const named = ([name]) => commandKey(name).startsWith(query)
  return Object.entries(modes)
    .filter(
      (row) =>
        named(row) ||
        Object.entries(commandNames).some(([key, value]) => value === row[0] && key.startsWith(query)),
    )
    .sort((a, b) => named(b) - named(a))
    .map(([name, row]) => ({ name, description: row[1] }))
}
export const roles = {
  Tutor: 'Explain step by step, check understanding and adjust the level.',
  Planner: 'Turn ideas into a simple plan: the steps in order and what to decide next.',
  'Devil’s advocate': 'Argue the other side and point out what everyone is missing.',
  Storyteller: 'Bring ideas to life with characters, scenes and vivid detail.',
  'Product strategist': 'Prioritise features, set the scope and define success.',
  'UX designer': 'Design the user journey and remove friction.',
  Engineer: 'Plan the architecture and identify technical trade-offs.',
  Researcher: 'Find the facts, limits and existing standards the work depends on, and say what is not certain.',
  Critic: 'Find weak points and suggest a practical fix.',
  Copywriter: 'Write concise, audience-specific copy with a clear action.',
  'Project manager': 'Break work into milestones, owners and deadlines.',
  'Growth lead': 'Develop acquisition and retention experiments.',
  Editor: 'Improve the structure, tone and clarity of the draft.',
}
export const formats = [
  'Summary',
  'Product brief',
  'Action plan',
  'Technical spec',
  'Decision memo',
  'Creative brief',
  'Research plan',
  'Outline',
  'Custom',
]
export const role = (name) => ({ name, task: roles[name] })
export function freshSession() {
  return {
    id: id(),
    title: 'New session',
    updated: Date.now(),
    mode: 'Co-create',
    lead: '',
    target: all,
    team: [],
    input: '',
    roles: {},
    context: { brief: '', audience: '', constraints: '', format: 'Summary' },
    messages: [],
    versions: [],
  }
}
export function add(s, author, text, extra = {}) {
  const m = { id: id(), author, text, role: s.roles[author]?.name, time: Date.now(), ...extra }
  s.messages.push(m)
  s.updated = Date.now()
  return m
}
export const latest = (s) => s.versions.at(-1)
export const dirty = (s) =>
  !!latest(s) && (latest(s).at !== s.messages.length || latest(s).context !== JSON.stringify(s.context))
export function snapshot(
  s,
  text,
  tag,
  base = {
    at: s.messages.length,
    context: JSON.stringify(s.context),
    cover: latest(s)?.cover ?? !!s.cover,
  },
) {
  const v = {
    text: text.trim(),
    tag,
    cover: base.cover ?? !!s.cover,
    at: base.at,
    context: base.context,
    number: nextVersion(s),
    time: Date.now(),
  }
  s.versions.push(v)
  s.updated = v.time
  return v
}
export function titleFrom(text) {
  const raw = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!raw) return 'New session'
  const stripped = raw
    .replace(
      /^(?:please |help me |can you |could you |i want to |i wanna |i'd like to |i’d like to |i’m building |i'm building |we need to |let's |lets |what(?:'s| is| are)(?: the)? |how (?:do|can|should) (?:i|we) |how to |build |write |make |create |design |develop |a |an |the )+/i,
      '',
    )
    .split(/\b(?:where|so that|because|which|while|when)\b|[.!?]\s|\n| that | with | in the /i)[0]
    .replace(/[^\p{L}\p{N}&'’ -]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const words = (stripped || raw).split(' ').filter(Boolean).slice(0, 6)
  const t = words.join(' ')
  return compact(t[0].toUpperCase() + t.slice(1), 42)
}
// A first step, refinement and validation test for each topic.
const ideas = [
  [
    /moneti[sz]|business model|pric[ie]|revenue|charge|paid tier|profit/i,
    'Keep the first useful outcome free. Offer paid history and exports for repeat use.',
    'Explain the upgrade at the point of a second use and keep the original result accessible.',
    'Show a pricing preview to ten returning users and count requests to join the paid pilot.',
  ],
  [
    /privacy|data protection|security/i,
    'Collect only essential fields. Set a retention period and allow deletion.',
    'Preview exactly what will be shared before asking for consent. Give the owner a way to revoke access.',
    'Revoke a test invitation and confirm the original link no longer works.',
  ],
  [
    /roadmap|timeline|milestone|sprint|deadline|week[s]?\b/i,
    'Spend the first quarter on a working prototype, the middle half on implementation and the rest on testing.',
    'Review the prototype with a user before implementation. Cut the lowest priority feature if they get stuck.',
    'Reserve the final day for an end-to-end rehearsal and a rollback check.',
  ],
  [
    /onboard|sign.up|first.time/i,
    'Open with a working example and one highlighted action. Let people try it before requesting details.',
    'Move sign-up to the first save and preserve progress if someone leaves that screen.',
    'Compare the percentage reaching a useful outcome before and after moving sign-up.',
  ],
  [
    /launch|acquisition|go.to.market|growth/i,
    'Invite a small pilot group from one relevant community. Share a short walkthrough with a single invitation.',
    'Offer a shareable example so pilot users can invite a peer after their first success.',
    'Compare activations from invitations and the original community post.',
  ],
  [
    /offline|no internet/i,
    'Keep a local copy of the latest work and queue changes offline.',
    'Show the last sync time. Offer a side-by-side choice if two edits conflict.',
    'Edit on two disconnected devices, reconnect both and check for lost changes.',
  ],
  [
    /accessibil|disabilit|inclusive/i,
    'Make the main flow usable with only a keyboard. Use explicit labels and announce progress to screen readers.',
    'Keep the same reading order at high zoom. Provide text descriptions for actions represented by colour or icons.',
    'Complete a full session with a keyboard and a screen reader, including recovery from an invalid input.',
  ],
  [
    /competi|differentiat|positioning/i,
    'Compare the product with the method people use today. Pick one task that currently forces them to switch tools.',
    'Show that task end to end in a one-minute demo. Highlight what the user can keep, edit and export.',
    'Give five target users the same job in both workflows and ask which result they would reuse.',
  ],
  [
    /risk|weakness|assumption|fail/i,
    'List what has to be true for a first-time user to return. Rank each assumption by the cost of getting it wrong.',
    'Test the most expensive assumption manually before building an integration. Offer an alternative path when it fails.',
    'Ask five users to come back voluntarily within a week. Interview anyone who stops halfway.',
  ],
  [
    /metric|kpi|measure|track success/i,
    'Make the first completed outcome the activation event. Count it once per project.',
    'Separate people who try the feature once from those who repeat it unprompted in the following week.',
    'Review completion, time to first outcome and seven-day return rate together before expanding the pilot.',
  ],
  [
    /trips?|travel|itinerar|destination|holiday|roam\b/i,
    'Put dates and destinations on one shared ballot. Give the organiser a shortlist when votes close.',
    'Let guests rank their top two options from a link. Flag ties for the organiser.',
    'Check whether three people vote on a trip within 24 hours.',
  ],
  [
    /\b(ai|gpt|claude|llm|agents?|models?|chatbot|copilot)\b/i,
    'Give each model a section to own and let everyone refer to the same brief.',
    'Let the user accept individual changes beside the draft without replacing their own writing.',
    'Compare the team’s draft with a solo draft. Track time spent and suggestions retained.',
  ],
  [
    /football|sport|soccer|scout|player|athlete/i,
    'Build a shortlist for one position. Put match minutes, skills and evidence clips on a player profile.',
    'Offer side-by-side comparisons with each rating linked to a match clip. Flag missing evidence.',
    'Ask three scouts to shortlist two players each and explain their picks.',
  ],
  [
    /budget|subscription|money|financ|expense|spending|payment/i,
    'Show upcoming costs and the balance left after each payment. Make recurring items easy to change.',
    'Highlight the first projected shortfall on a calendar and offer a reminder before it happens.',
    'Ask five users to spot their next shortfall in a sample month and check their answers.',
  ],
  [
    /habit|fitness|wellness|workout|exercise|gym|running/i,
    'Start with one daily goal, a one-tap check-in and a weekly recap.',
    'Let people choose a lighter goal on busy days and resume after a missed day without resetting progress.',
    'Count how many people record progress on three different days in the first week.',
  ],
  [
    /meal|food|recipe|kitchen|restaurant|grocery/i,
    'Suggest three meals based on available ingredients, budget and preparation time. Combine them into a shopping list.',
    'Offer substitutions and flag over-budget items before confirmation.',
    'Ask five people to plan three meals within their own budget and record unaided completions.',
  ],
  [
    /study|student|educat|learn|tutor|school|lesson|revision|course/i,
    'Use one diagnostic question to identify a skill gap and set a practice task.',
    'Show a worked example after the first attempt, then let learners retry with a fresh question.',
    'Compare unaided performance before practice and one week later.',
  ],
  [
    /rota|shift|staff|schedule/i,
    'Match availability to required coverage for a week and total each person’s hours.',
    'Highlight uncovered shifts and conflicting assignments before manager approval.',
    'Compare unfilled hours and manual corrections with a past week.',
  ],
  [
    /api\b|architect|backend|database|software|deploy/i,
    'Define one request contract with a job ID, explicit states and clear failure cases.',
    'Keep retries safe with an idempotency key. Save failures for review.',
    'Repeat a timed-out request and verify that exactly one job is created.',
  ],
  [
    /video|podcast|animation|creator|audio|studio/i,
    'Turn a rough idea into one editable scene with a script, timing and visual cues.',
    'Offer a short preview and let the creator replay just the edited segment.',
    'Observe three creators making their first clip. Record where they need help.',
  ],
  [
    /marketplace|rental|shop|seller|vendor/i,
    'Launch in one city with one category and a simple reservation request.',
    'Show availability and total cost up front. Offer sellers a single accept or decline action.',
    'Count requests receiving a useful reply within one day.',
  ],
  [
    /research|paper|study|experiment|thesis/i,
    'Define a falsifiable question, one baseline and a primary outcome before collecting data.',
    'Reserve an evaluation sample. Report variation across subgroups and inspect baseline errors.',
    'Repeat the comparison on unseen data and report uncertainty.',
  ],
  [
    /app\b|product|mvp|dashboard|website|tool|system/i,
    'Build one end-to-end task with a sample project people can change and save.',
    'Show a filled-in example and an undo action so first-time users can explore safely.',
    'Ask five first-time users to complete the main task unaided. Record where they hesitate.',
  ],
  [
    /.*/,
    'Start with a one-page proposal and one concrete example of what changes for the intended audience.',
    'Show the example first and ask a reader to describe the next action in their own words.',
    'Give the draft to three readers and record the steps that need extra explanation.',
  ],
]
// Use the substance of the preceding proposal to shape a simulated review.
const challenges = [
  [
    /meal|recipe|substitution|ingredients|grocery/i,
    'A cheap recipe can still be expensive if the user has to buy an entire pack of each ingredient.',
    'Calculate the basket from whole packs and use leftovers in the next meal.',
  ],
  [
    /over-budget|basket|shopping list/i,
    'An automatic substitution might ignore an allergy or remove a favourite ingredient.',
    'Keep dietary restrictions fixed and ask before replacing an ingredient.',
  ],
  [
    /comparison|evidence|rating/i,
    'Raw totals can favour players who simply had more time on the pitch.',
    'Show minutes alongside comparable per-match rates and flag small samples.',
  ],
  [
    /tie|ranking|top two/i,
    'The most popular choice might still be impossible for one person.',
    'Separate hard constraints from preferences before ranking the options.',
  ],
  [
    /revis|accept individual|author approve/i,
    'Accepting one suggestion in isolation can leave conflicting information elsewhere in the draft.',
    'Highlight related sections for review before saving a new version.',
  ],
  [
    /substitutions|lighter goal|resume after/i,
    'Changing the target midweek can make progress hard to interpret.',
    'Keep the original target visible beside the adjustment.',
  ],
  [
    /trip|ballot|destination|guest|vote/i,
    'A vote can end in a tie, or leave out the one person with a fixed travel date.',
    'Let the organiser set non-negotiable dates and resolve ties before publishing.',
  ],
  [
    /model|draft|suggestion/i,
    'A second writer can undo a good edit without explaining why.',
    'Keep revisions separate until the author approves them.',
  ],
  [
    /player|scout|match clip/i,
    'A polished highlight reel can hide missing match context.',
    'Ask scouts to inspect one unedited passage of play before confirming a selection.',
  ],
  [
    /balance|cost|payment|budget/i,
    'An estimate can look like a confirmed payment and make the available balance misleading.',
    'Let people mark an amount as estimated and correct it before relying on the total.',
  ],
  [
    /free|paid|pricing|upgrade/i,
    'Interest in a free preview may tell us very little about willingness to pay.',
    'Track requests for the paid pilot separately from free sign-ups.',
  ],
  [
    /job|retry|request|service|version/i,
    'A timeout can look like failure even after the server accepts the work.',
    'Look up the existing job by its ID before creating another.',
  ],
  [
    /offline|sync|edit/i,
    'Two people can make conflicting changes while disconnected.',
    'Keep the earlier version until both changes have been reviewed.',
  ],
  [
    /goal|habit|progress/i,
    'A broken streak can make people feel they have lost all their progress.',
    'Show a weekly total and let people resume without a penalty.',
  ],
  [
    /learner|skill|question|diagnostic/i,
    'A familiar question can make memorisation look like understanding.',
    'Check the skill again with a different example.',
  ],
  [
    /community|pilot|growth/i,
    'Early volunteers may already understand the product.',
    'Invite at least one person who has never seen a demo.',
  ],
  [
    /flow|sample|task|example/i,
    'A polished example can hide the effort required to start from scratch.',
    'Run the same task again with a blank project and compare the two runs.',
  ],
  [
    /.*/,
    'We still need to see whether someone can finish the first step without help.',
    'Give one person the draft without an introduction and record the first question they ask.',
  ],
]
/** @param {import("../core/types.ts").Turn | undefined} quote */
export function exampleReply(s, a, prompt, quote, peer) {
  const { brief, audience, constraints } = s.context
  const round = s.messages.filter((m) => m.author === 'You').length
  const match = (str) => ideas.find(([re]) => re.test(str))
  const raw = match(prompt.startsWith('Use the shared brief to create a ') ? brief : prompt)
  const imported = [...s.messages].reverse().find((m) => m.manual && m.author !== 'You')
  const kit =
    raw === ideas.at(-1)
      ? match(
          (quote?.text || '') +
            ' ' +
            brief +
            ' ' +
            s.title +
            ' ' +
            (imported?.text || '').slice(0, 2000),
        )
      : raw
  const [, core, refine, test] = kit
  function proposal(who, second) {
    const { name, task } = s.roles[who] || { name: '', task: '' },
      r = name + ' ' + task
    if (/copywriter|branding/i.test(r))
      return (
        'Lead with “' +
        (s.title.match(/budget/i)
          ? 'Know what’s left before you spend.'
          : s.title.match(/roam|travel/i)
            ? 'Pick a trip everyone can make.'
            : 'See what you can do with ' + compact(s.title, 42) + '.') +
        '” Follow it with one concrete example and a “Try it now” button.'
      )
    if (/engineer|architect|developer|backend/i.test(r))
      return kit[0].test('backend')
        ? core
        : 'Build one path from input to saved result. Store the owner, version and timestamp with each change. Check for conflicting writes before saving.'
    if (/research|scientist|analyst/i.test(r)) return test
    if (/growth|sales|market/i.test(r))
      return 'Recruit ten pilot users from one community. Track completions and ask returning users for a referral.'
    if (/manager|planner|operat/i.test(r))
      return 'Assign one owner to the prototype and another to testing. Review a working example halfway through and cut anything that delays the pilot.'
    if (/designer|UX|editor|critic/i.test(name)) return refine
    return second ? refine : core
  }
  const choice = proposal(a, !!peer)
  const used = new Set(s.messages.filter((m) => !m.error).map((m) => m.takeaway))
  const idea = [choice, refine, core, test].find((v) => !used.has(takeaway(v))) || choice
  const previous = quote || peer
  const prior = previous?.takeaway || previous?.text || idea
  const candidates = challenges.filter(([re]) => re.test(prior))
  const [, risk, fix] =
    candidates.find(([, risk]) => !s.messages.some((m) => m.text.includes(risk))) || candidates[0]
  const constraint =
    constraints && round === 1 ? '\n\n**Scope check**\n' + compact(constraints, 150) : ''
  const intro = audience ? 'For **' + compact(audience, 70) + '**, I’d start here.' : ''
  const review =
    (peer && s.mode === 'Critique') ||
    s.roles[a]?.name === 'Critic' ||
    /\b(critique|review|challenge)\b/i.test(prompt)
  if (review) return { text: risk + '\n\n' + fix, takeaway: fix }
  if (quote) return { text: fix + '\n\n' + test, takeaway: fix }
  const handoff =
    peer && s.mode === 'Handoff' ? '\n\n**Acceptance check**\n' + (test === idea ? fix : test) : ''
  return { text: [intro, idea + constraint + handoff].filter(Boolean).join('\n\n'), takeaway: idea }
}
export function consolidate(s) {
  const v = latest(s),
    aside = setAside(current(s.messages), s.picks),
    recent = current(s.messages.slice(v ? v.at : 0)).filter((m) => !aside.has(m.id))
  const first = s.messages.find((m) => m.author === 'You'),
    { format, brief, audience, constraints } = s.context
  const req = recent.filter(
    (m) =>
      m.author === 'You' &&
      (v || m !== first) &&
      ![
        'Critique this suggestion and propose a practical fix.',
        'Build on this suggestion with a concrete next step.',
      ].includes(m.request || m.text),
  )
  const contributions = recent
    .filter((m) => m.author !== 'You' && !m.error)
    .sort((a, b) => (a.section ?? 1) - (b.section ?? 1))
  const choices = [
    ...new Set(
      contributions.flatMap((m) => [m.takeaway || takeaway(m.text), m.safeguard]).filter(Boolean),
    ),
  ].filter((t) => !v || !v.text.includes(t))
  const items = v
    ? [v.text]
    : ['# ' + s.title, '## ' + format + '\n' + (brief || first?.request || first?.text || s.title)]
  if (
    !v &&
    brief &&
    first &&
    !first.replyTo &&
    (first.request || first.text) !== brief &&
    !first.text.startsWith('Use the shared brief to create a ')
  )
    items.push('## Original request\n' + (first.request || first.text))
  if (!v || v.context !== JSON.stringify(s.context)) {
    const lines = [
      v && format,
      v && brief,
      audience && 'Audience – ' + audience,
      constraints && 'Constraints – ' + constraints,
    ].filter(Boolean)
    if (lines.length) items.push((v ? '## Revised brief' : '## Scope') + '\n' + lines.join('\n'))
  }
  if (req.length)
    items.push('## New direction\n' + req.map((m) => '- ' + (m.request || m.text)).join('\n'))
  const labels = {
    Summary: ['Key points', 'Suggestions', 'Next steps'],
    'Action plan': ['First steps', 'Delivery', 'Milestone check'],
    'Decision memo': ['Recommendation', 'Trade-offs', 'Decision criteria'],
    'Research plan': ['Approach', 'Experiment design', 'Validation'],
    'Technical spec': ['Design', 'Implementation', 'Acceptance criteria'],
    'Creative brief': ['Concept', 'Execution', 'Review'],
    'Product brief': ['Core experience', 'Design priorities', 'Success measure'],
  }[format] || ['Direction', 'Proposal', 'Next step']
  if (choices.length) {
    if (v || choices.length > 5)
      items.push(
        '## ' + (v ? 'Proposed changes' : labels[1]) + '\n' + choices.map((c) => '- ' + c).join('\n'),
      )
    else {
      const sections = [[], [], []]
      for (const c of choices) {
        const message = contributions.find((m) => (m.takeaway || takeaway(m.text)) === c)
        sections[message?.section ?? 1].push(c)
      }
      sections.forEach((list, i) => {
        if (list.length)
          items.push(
            '## ' +
              labels[i] +
              '\n' +
              (list.length === 1 ? list[0] : list.map((c) => '- ' + c).join('\n')),
          )
      })
    }
  }
  return items.join('\n\n')
}
export function manualPrompt(s, m, participants = memberNames(s)) {
  const label = (x) => (s.roles[x]?.name ? x + ' (' + s.roles[x].name + ')' : x)
  const peers = participants.filter((x) => x !== m).map(label)
  const job = s.roles[m] || { name: '', task: '' }
  return [
    'You are ' +
      label(m) +
      ' in a ' +
      s.mode.toLowerCase() +
      ' session' +
      (peers.length ? ' with ' + peers.join(', ') : '') +
      (job.task ? '. ' + job.task : '.'),
    modes[s.mode][1],
    ...Object.entries(s.context)
      .filter(([, v]) => v)
      .map(([k, v]) => k + ' — ' + v),
    ...current(s.messages).map(
      (item) =>
        item.author +
        (item.manual
          ? item.simulated
            ? ' (imported simulation)'
            : ' (imported)'
          : item.author === 'You' || item.live
            ? ''
            : ' (simulated)') +
        ' — ' +
        item.text,
    ),
    s.quoteId &&
      'Respond specifically to this contribution — ' +
        (s.messages.find((r) => r.id === s.quoteId)?.text || ''),
    latest(s) && 'Draft\n' + latest(s).text,
    s.input && 'Next request\n' + s.input,
    'Return your contribution. Separate assumptions from evidence.',
  ]
    .filter(Boolean)
    .join('\n\n')
}
