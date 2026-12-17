import { panelKeys } from './shortcuts.js'

export function helpRows(modifier) {
  const keys = [
    ['Search sessions', modifier, 'K'],
    ['Send message', 'Enter'],
    ['New line', 'Shift', 'Enter'],
    ['Save synthesis', modifier, 'S'],
    ...panelKeys.map(({ digit, label }) => [label, modifier, 'Shift', digit]),
    ['Close menu or dialog', 'Esc'],
  ]
  const guide = [
    ['SlidersHorizontal', 'Model roles', 'Choose who starts and what each model does.'],
    [
      'AtSign',
      'Session models',
      'A message with no @ goes to every selected model, lead first. Use @name for one model or @all for the session. A model asks another to reply with @name. A name without @ does not.',
    ],
    [
      'Slash',
      'This message',
      'Start with /co-create, /parallel, /critique, or /handoff. It applies to that message only.',
    ],
    [
      'Slash',
      'This message',
      'Start with /co-create, /parallel, /critique, or /handoff. It applies to that message only.',
    ],
    ['MessagesSquare', 'Feedback', 'Use a reply’s ••• menu to ask for a critique.'],
    ['FilePenLine', 'Synthesis', 'Collect replies, edit the draft and save a version.'],
  ]
  return { keys, guide }
}
