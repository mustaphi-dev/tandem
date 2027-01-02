# Tandem: what holds it together

**The idea: the page is one chat.** You ask a question at the top. By the bottom it has become a finished document, filed away. Every section is the next moment of the same session.

## Five rules

1. **White is you. Colour is them.** Your question, your buttons and your half of every heading are white. An AI is always one of the five colours, and nothing else on the page is coloured.
2. **The thread is the chat.** One grey line joins the bots in the hero, runs down the page from section to section, and ends at the last picture. It always carries something from someone to someone. It is never decoration.
3. **Everything is cut from paper.** Bots, cards, folders, the document, the lock: flat shapes, paper grain, layers. Dark things are black card. No metal, glass, glow or gradient. Depth comes from overlap and from a second flat tone on an edge.
4. **Headings are a conversation.** First line, white: what you do. Second line, grey: what they do. "You" and "They" start them.
5. **One cast, one job each.** They keep name, colour and temperament everywhere.

| Bot | Name and job | How it behaves |
|---|---|---|
| circle, blue | Planner | Goes first, rolls in, eager |
| hexagon, orange | Editor | Steady, holds things up, tidies |
| triangle, green | Critic | Pokes with its point, squints |
| ghost, cream | Devil's advocate | Pops up from behind things |
| cloud, purple | Storyteller | Floats, arrives late with an idea |

The bots are named by their jobs, never after an AI company or its model. In the product any model can take any of these
jobs. The companies' logos appear in one place, the "Run the AIs you like" cards, in white beside the name (the owner's
choice). The tools people connect show their marks in black on paper.

## The story: dinner for twelve

Session name everywhere: **Dinner for twelve**. Facts everywhere: Saturday 13 March, twelve people, two don't eat meat, three are driving, one oven, £210.

| Section | Heading | The moment |
|---|---|---|
| Hero | One chat. / Multiple AIs. | The cast, and the thread |
| Ask | You ask once. / They all answer. | "Dinner for twelve, two of them vegetarian. £210 and one oven. What do I cook?" Three answers, one clash (one oven), settled: two roast chickens and a mushroom pie |
| Modes | You choose how. / They work it out together. | Four ways to work on the same dinner |
| Document | You have the last word. / They do the writing. | The plan for the dinner, with their changes to accept or reject |
| Yours | You hold the keys. / They come when invited. | Which AIs, which tools, which people, and a lock, in a row. The page holds still while your scrolling moves the row sideways to its last card. Your message on the thread below shows how far you are |
| Close | You go first. / They're ready when you are. | The dinner is filed; the next folder is yours |

## Measures

- Everything hangs from one left edge. Headings are always left, never centred.
- Four text sizes: `.title`, `--sub` (sub-headings), `--body`, `--note`. Nothing smaller than `--note`.
- Two corners: `--radius` for panels, `--paper-radius` for paper. Pills are only for buttons.
- Three surfaces: `--bg`, `--card` (black card), `--paper` (the document and every sheet).
- Motion has two speeds: paper slides (`--out`), bots bounce (`--spring`).

## Beyond the landing page

`src/start.ts` shows visitors the landing page at `/`. People who are signed in get the start screen there instead.

Tokens, headings, buttons and bots live in `brand.css`. Put `class="tandem"` on a page's root to use them.

Sign-in, sign-up, password reset and connection problems (`components/AuthPage.tsx`, `RecoveryPage.tsx`) keep the
same rules: you are the white dot, the thread is your message on its way, and the cast looks over the card. They
shut their eyes while a password is typed or shown. When Tandem can't connect, the thread is cut.

The start screen (`components/Welcome.tsx`) picks up where the landing page ends. The cast looks over the message box and
reads along while you write, and your message moves down the thread to the Planner. It is always dark, in both themes.

The opening animation (`public/assets/opening.svg`, used by `index.html` and public pages) is the message going from bot to
bot. Its outlines are copies of the ones in `Bot.tsx`, so it can show before the app loads. Change them together.

## The workspace

The workspace keeps its own tokens (`style.css` for light, `theme.css` for dark), because people can choose a theme there.
The same rules hold:

- **You are white, or black in the light theme:** your buttons, switches, ticks and links. There is no accent colour.
- **Colour is theirs:** the bots, the AI companies' logos, and one bot colour per account in the usage charts. Red, green
  and amber stay for errors, saved and warnings. Keyboard focus is white, or black in the light theme. On the landing page it is blue, because it has to show on black and on paper.
- **The cast appears where there is nothing to read yet:** over the message box in a new session, and over the PIN. They shut
  their eyes while you type a PIN, and in a session that won't be saved. They never sit beside a conversation.
- **Type:** Google Sans Flex everywhere. Inter is only for alphabets it lacks.

The privacy notice and `connected.html` are plain files in `public/`, so they carry copies of the colours.
