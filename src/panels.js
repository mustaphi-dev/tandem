import { panelKeys } from './shortcuts.js'

/**
 * The shortcuts, grouped by where they work.
 * @returns {[title: string, rows: string[][]][]}
 */
export const shortcutGroups = (modifier, installed = false) => [
  [
    'Anywhere',
    [
      ...(installed
        ? [['New session', modifier, 'N']]
        : [
            ['New session', modifier, 'Shift', 'O'],
            ['New session, in the installed app', modifier, 'N'],
          ]),
      ['Search sessions', modifier, 'K'],
      ...panelKeys.map(({ digit, label }) => [label, modifier, 'Shift', digit]),
      ['Close a menu or window', 'Esc'],
    ],
  ],
  [
    'In the message box',
    [
      ['Send message', 'Enter'],
      ['Start a new line', 'Shift', 'Enter'],
      ['Mention a model', '@'],
      ['Choose how models work', '/'],
      ['Add photos and files', modifier, 'U'],
      ['Discard a recording', 'Esc'],
    ],
  ],
  ['In the synthesis', [['Save synthesis', modifier, 'S']]],
]

// Icon, what someone wants to do, how to do it, and an example they can type.
export const guide = [
  [
    'MessagesSquare',
    'Ask several models at once',
    'A session starts with one model. Add more with the models button in the message box. They reply in turn and can build on each other.',
  ],
  [
    'AtSign',
    'Ask just one',
    'Type @ and its name. @all asks everyone in the session.',
    '@GPT What did we miss?',
  ],
  [
    'Globe',
    'Get current answers',
    'Models search the web when a question needs it. The pages they used are linked under the reply.',
    'What changed in the latest Node.js release?',
  ],
  [
    'Columns3',
    'Compare answers side by side',
    'Start with /parallel. Choose “Use this one” to carry on from the answer you like.',
    '/parallel Plan a weekend in Porto',
  ],
  [
    'Slash',
    'Change how they work together',
    '/co-create builds on each idea, /critique looks for weak points, and /handoff passes the work along. It applies to that message only.',
  ],
  [
    'Scale',
    'See where they disagree',
    'After two or more full replies, Tandem shows where the models agree and differ. “Settle this” asks them to work it out.',
  ],
  [
    'Paperclip',
    'Bring in your own material',
    'Use + for photos, PDFs, Word and text files. You can also paste a whole conversation from another AI app.',
  ],
  [
    'Mic',
    'Speak instead of typing',
    'Press the microphone and talk. Send when you are done, or stop to fix the words first.',
  ],
  [
    'BookOpen',
    'Give every model the same background',
    'Open Shared context to add a note and files, or to give a model a role. Roles decide who answers first.',
  ],
  [
    'FilePenLine',
    'Turn the chat into a document',
    'Open Synthesis, pick a type such as Summary, and create it. You can edit it, publish it as a page, or download it as Word or PDF.',
  ],
]
