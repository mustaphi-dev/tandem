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
      'The first message goes to every selected model. Later, no @ goes to the first to respond. Use @name or @all to choose.',
    ],
    ['MessagesSquare', 'Feedback', 'Use a reply’s ••• menu to ask for a critique.'],
    ['FilePenLine', 'Synthesis', 'Collect replies, edit the draft and save a version.'],
  ]
  return { keys, guide }
}
