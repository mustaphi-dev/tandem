import { freshSession, role, latest, add, snapshot } from '../src/workspace.js'

export const models = ['GPT', 'Claude']
export const other = (a) => models.find((name) => name !== a)
export function pairedSession() {
  const s = freshSession()
  s.team = models.map((family) => ({ handle: family, family }))
  s.lead = 'GPT'
  s.roles = { GPT: role('Product strategist'), Claude: role('UX designer') }
  return s
}

function stampDay(s, days) {
  const when = new Date()
  when.setDate(when.getDate() - days)
  if (days === 0) when.setTime(Date.now() - (s.cover ? 4 : 75) * 60000)
  else when.setHours(13 + (s.mode === 'Parallel' ? 0 : 2), 12, 0, 0)
  s.updated = when.getTime()
  s.messages.forEach((m, i) => (m.time = s.updated - (s.messages.length - 1 - i) * 60000))
  latest(s).time = s.updated
  return s
}
export function exampleData() {
  const s = pairedSession()
  s.title = 'Travel planner MVP'
  s.cover = true
  s.context = {
    brief: 'Define the first version of Roam, a travel planner that helps friends agree on a trip.',
    audience: 'Small groups of friends planning a holiday',
    constraints: 'Mobile first. Keep bookings and payments out of the MVP.',
    format: 'Product brief',
  }
  add(
    s,
    'You',
    'I want to build Roam, a travel app that helps friends plan trips together. What should we focus on for the MVP?',
  )
  add(
    s,
    'GPT',
    'I’d focus on the hardest part of group travel — **getting everyone to agree.** Start with three features.\n\n- A shared board for trip ideas\n- Voting on dates and destinations\n- A simple day-by-day itinerary',
    { takeaway: 'Keep a shared board, votes on dates and destinations, and a day-by-day itinerary.' },
  )
  add(
    s,
    'Claude',
    'I like the voting idea, but asking everyone to sign up first could slow things down. Let friends **vote from a shared link** without creating an account.',
    {
      note: 'Building on GPT',
      takeaway: 'Let friends vote from a shared link without creating an account.',
    },
  )
  add(
    s,
    'GPT',
    'Good point. I’d make guest voting the default and measure how many groups reach a decision within 24 hours. Bookings and payments can wait.',
    {
      note: 'Refining with Claude',
      takeaway: 'Track groups reaching a decision in 24 hours. Defer bookings and payments.',
    },
  )
  snapshot(
    s,
    '# Roam — MVP brief\n\n## Overview\nRoam helps groups of friends turn scattered trip ideas into a shared itinerary everyone agrees on.\n\n## Core features\n- Shared board for trip ideas\n- Link-based voting without sign-up\n- Day-by-day group itinerary\n\n## Success metric\nPercentage of groups that agree on a destination within 24 hours.\n\n## Out of scope\nBookings, payments and expense splitting.',
    'Initial synthesis',
  )
  return {
    sessions: [stampDay(s, 0)],
    library: { team: [], roles: {} },
    active: s.id,
    accounts: [],
    enter: true,
    name: 'Example',
  }
}
