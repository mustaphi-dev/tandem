# Chat and AI interfaces

Two kinds of source here:

- **Published guidance and libraries**, which are checked: OpenAI's Apps SDK UI guidelines, Vercel's AI Elements component library, and Nuxt UI's chat components.
- **Observed patterns** in public apps such as Claude, ChatGPT and Grok. These are what anyone can see by using the apps. They are not internal design specs, and the apps change often.

## Standard building blocks

Open-source AI UI libraries have settled on the same parts. AI Elements (React, built on shadcn/ui) includes Conversation, Message, PromptInput, Reasoning and Tool components, plus sources and actions (verified 2026-12-19). Nuxt UI (Vue) has ChatMessages, ChatMessage, ChatPrompt, ChatReasoning, ChatTool and ChatAttachment (verified 2026-12-19).

| Part | What it does | Rules |
|---|---|---|
| Conversation | Scrollable list of messages | Auto-scroll while streaming only if the user is already at the bottom. If they scrolled up, show a "jump to latest" button instead. |
| Message | One turn | User and assistant turns are visually distinct. Assistant text renders Markdown with code highlighting. Long code blocks get a copy button. |
| Prompt input (composer) | Where the user types | Pinned to the bottom. Grows with content up to a max height, then scrolls. Enter sends, Shift+Enter adds a line (observed convention). Attachments show as removable chips above the text. |
| Send / stop | Primary control | The send button turns into a stop button while a response streams (observed). Stopping keeps the partial answer. |
| Reasoning | The model's thinking, for reasoning models | Collapsed by default with a short label. User can expand. |
| Tool call | Shows what the model did (search, run code, call an API) | Show status: running, done, failed. Collapsible details. Never hide that an external action happened. |
| Sources / citations | Links that back up the answer | Inline markers or chips that open the source. |
| Message actions | Copy, retry, edit, feedback | Shown on hover or focus, muted, one row (observed). Must also work by keyboard. |
| Empty state | First screen | A short greeting and 3 to 4 suggested prompts relevant to the product. Not a wall of features. |

## Layout (observed)

- A centred reading column, roughly 700 to 800px wide, even on wide screens. Long lines of text are hard to read.
- A left sidebar for conversation history and projects, collapsible to icons.
- Optional side panel or canvas for long outputs (documents, code, previews) so the chat stays readable.
- Very little colour. The accent is used for the send button and links. Everything else is neutral greys.
- Comfortable body text, around 15 to 16px, with generous line height.

## Behaviour

- **Streaming:** show text as it arrives. Show a subtle typing or thinking indicator before the first token. Do not animate every word; it slows reading.
- **Errors:** keep the user's message, show what failed, offer retry. Never lose the prompt.
- **Long waits:** show what is happening ("Searching the web", "Reading 3 files") using tool-call status.
- **Edits and regeneration:** editing a past message or regenerating creates a branch. Let users move between versions.
- **Model and mode selection:** keep it near the composer, small, and remembered between sessions.
- **Keyboard:** focus the composer on load. Escape stops generation or closes panels (check for conflicts).
- **Accessibility:** new assistant messages are announced politely to screen readers once complete, not token by token.

## Trust and safety

- Make clear what is AI-generated. In the EU, the AI Act has transparency duties (see `eu-compliance`).
- Show sources for factual claims where the product can.
- Before the model takes an action that changes something outside the chat (sends an email, makes a purchase), show what it will do and ask for confirmation.
- Do not store or train on user conversations without saying so clearly. This is personal data under UK and EU law.

## Apps inside ChatGPT

If you build an app that runs inside ChatGPT, follow OpenAI's Apps SDK UI guidelines. OpenAI offers an optional component library, `@openai/apps-sdk-ui`, with Tailwind styling and CSS variable tokens, to match the ChatGPT design system (verified 2026-12-19). Design so the always-present system composer can trigger your tools.

## Libraries

| Stack | Library | Notes |
|---|---|---|
| React | AI Elements (Vercel) | Built on shadcn/ui, for use with the AI SDK. Installed as editable source files. Targets React 19 and Tailwind CSS 4 (verified 2026-12-19). |
| Vue / Nuxt | Nuxt UI chat components | Designed to work with the Vercel AI SDK (verified 2026-12-19). |
| Any | AI SDK (Vercel) | Streaming, tool calls and chat state. Check the current version before use. |
