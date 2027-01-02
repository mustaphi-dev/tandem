# Tandem

A private workspace for working with multiple AI models. Start a session, choose participants and responsibilities, then turn the conversation into a versioned Markdown document.

## Run locally

Use Node.js 24, npm, Docker and the AWS CLI with the Amplify Gen 3 commands. Run these commands from the repository root.

```sh
npm ci
aws amplifygen3 local run
```

`local run` starts the local backend (Postgres, sign-in and the Data API) in Docker, applies `migrations/` and starts the Vite dev server on [localhost:5173](http://localhost:5173/). The dev server mounts the API under `/api`. Replies use Amazon Bedrock with your AWS CLI sign-in (`aws login`), in `BEDROCK_REGION` or `us-east-1`.

```sh
npm run typecheck
npm test
npm run build
```

The tests run the migrations against an in-process Postgres (PGlite) and mock provider responses. `npm run build` writes the client to `build/client` and the API server to `build/server/node.js`.

## Get started

Create an account with your email and a password of at least 10 characters, or sign in from the landing page. **Forgot password?** emails a one-hour reset link. An idea typed on the landing page before signing in opens as your first session.

1. A new account starts with three included models: @GPT (GPT-OSS 120B, product strategist), @DeepSeek (DeepSeek V3.2, critic) and @Mistral (Mistral Large 3, editor). A new session starts with the first one; add others with the models button, `@name` or `@all`. There is nothing to connect or pay for.
2. **Integrations → Models → Explore** lists the AIs, and each one’s page lists its models, the ones you added first. Included models: GPT-OSS, DeepSeek, Mistral Large and Pixtral, Amazon Nova, Qwen3, Kimi and MiniMax. Nova, Pixtral and Qwen3 VL read photos. Choose a model, then save it with a default role and, if you like, your own name for it.
3. Pick saved models below the composer or type `@`. Named mentions attach configured models to the session and address only those models for that turn. `@all` reaches everyone in the session.
4. Each person gets 1,000,000 tokens for the included models, once, shown under **Settings → Usage**. After that they connect their own account. With an OpenRouter account, models that make pictures work too: ask for one or several, and for a shape such as 16:9 if it matters. **All types** in Explore shows only those.
5. Open **Shared context** to write a note every model reads, add files, and give each model any role you like. All of it is optional. Models answer from top to bottom. When you give them roles, a small model sorts the list to suit, and you can drag a model to change it. Each does its own part, and a reviewer can send the work back once to be corrected. A new session starts with the models you chose last, without their roles. A model has the shortest name that tells it apart in the session, such as Claude, or Claude Opus next to Claude Sonnet. The first message only supplies a session title. Co-create, Handoff and Critique run sequentially. Parallel gives everyone the same starting transcript and shows the answers side by side. **Use this one** continues from one of them and leaves the others out until you choose **Show all answers**. A failed reply is marked in place and excluded from later prompts. **Try again** on a reply in the latest round asks that model once more, and **Edit** on your latest message sends it again with new replies. The earlier text is hidden, not deleted.
   In Parallel, when the answers conflict on something that matters, a short card shows where they differ. **Settle this** puts a difference back to the models. The card is one extra model call on the same allowance.
6. **Create synthesis** asks the first model in the list to write the deliverable. The menu beside it sets what kind of document that is, such as a summary, an action plan or an outline. Choose another one later and the document is written again in that form. **Update synthesis** has it revise the saved draft with the new turns. Each changed paragraph, list or table then appears as a tracked change: accept or reject each one, then **Save version**. The editor also lists points where contributors still disagree. **Ask the team** puts one back to all models in the composer. The arrow beside the button picks another model or combines takeaways without a model call. Use the pencil to edit or preview Markdown and version history to restore a previous draft.
7. To work with other people, open a session's menu and choose **Copy invite link**. Anyone with a Tandem account who opens the link joins the session. If they're signed out, they join right after signing in or creating an account. Collaborators see the conversation, the shared context and every saved version. Their messages appear in your transcript under their name within a few seconds. Replies to their messages count against their own allowance and come from their own models. Only you can edit the brief, the draft or the title. **Stop sharing** removes everyone and invalidates the link. A collaborator can choose **Leave** at any time.

In **Synthesis → Edit**, select text and use the formatting bar. Bold and italic also support Cmd/Ctrl+B and Cmd/Ctrl+I. **Insert image** places an image at the cursor. Click an inline image to edit its Markdown or delete it. **Add cover** places a wide image above the title. You can also paste or drop an inline image. PNG, JPEG and WebP files up to 15 MB are resized and re-encoded before storage. Preview checks the layout and Save changes creates a version.

A message and Shared context together hold up to 20 photos and about 5 MB of text. When a file is too long for a model, Tandem gives it the start, the end and the parts that match your question, and tells it so. Uploaded files are private to the session owner. Markdown downloads embed images and workspace backups include uploaded files. Model prompts can include the image description and relative Markdown reference. They do not include the uploaded bytes.

Use Command on macOS or Control elsewhere with Shift and **1** for the sidebar, **2** for synthesis or **0** for both. Command or Control with **K** opens and focuses session search. Press it again to close search. Command or Control with **S** saves an open draft.

## Storage and privacy

The API verifies the Amplify sign-in JWT on every request and scopes all data to that user. Each user has separate sessions, messages, versions and provider credentials. Image requests from the page carry the same short-lived token in a cookie limited to `/api` and to reads. Writes are debounced per record, with append-only turns and versions. Each transaction checks a revision. If two tabs or devices change the same session, the second save reads the newer copy, adds its own changes and saves again. A synthesis draft that was changed in both stays open, and the other text is kept as a version. A tab that comes back to the front reads what changed (ADR-0059). A temporary session is held in the tab and never sent to be saved, unless the person keeps it (ADR-0060). In a shared session, collaborators can only add turns, and the open session polls for new ones every four seconds while the tab is visible. Collaborators never receive the owner's composer text, pending edits or uploaded images, so images in a shared draft show only for the owner.

Open **Settings** from the sidebar to edit your name, chat text size and timestamps. Enter sends a message and Shift+Enter adds a line. While the message box is empty, its button records speech and turns it into text; this happens on your device with [TinyASR](https://github.com/dkaraush/tinyasr), which hears which of 74 languages you speak. The first time, it downloads about 40 MB for your language. A recording ends after 10 minutes. If it can’t run, the browser’s own speech recognition is used. Command or Control+Shift+O starts a new session. So does Command or Control+N once Tandem is installed as an app; a browser tab keeps that one for a new window. Attach photos, PDF, Word (.docx) and text files with **+**. PDF and Word files are read on your device, and only their text is kept, up to 50,000 characters. Paste a conversation from another AI app into the message box, or attach a ChatGPT or Claude export (ZIP or JSON), and sending adds it as separate messages by speaker. Other long text (up to 50,000 characters) is attached as a file, and so is the file behind a public GitHub or Google Drive link. Choose a default collaboration mode and synthesis format for new sessions. Use **Sign out** to end the session on this device.

**Settings → Download workspace** exports a JSON snapshot of the current workspace including draft text, conversation history, versions, account labels and model profiles. It excludes keys and sign-in challenges. Treat the download as private.

**Version history** in the synthesis lists every saved version. The session's owner can restore or delete one.

**Publish** in the synthesis header makes a public page of the latest saved synthesis, without the chat. **Download** saves it as Word, PDF or Markdown.

**Lock session** in a session's menu moves it to **Locked** in the sidebar, behind a 4-digit PIN. It leaves search, Files and backups until you enter the PIN, and locks again when you reload or leave the tab for a minute. If you forget the PIN, reset it with your Tandem password. Shared and public sessions can't be locked.

**Share** and **Shared context** are next to the Synthesis button at the top right, while its panel is open. **Share → Create public link** makes a read-only copy of a session that anyone can open without an account. It shows the chat and the latest saved synthesis with first names only, never Shared context or files, and stays as it was until you press **Update**. **Turn off** ends the link. Readers can report a page. To see reports, run `select token, owner, session, reports from tandem.public_pages where reports <> '[]'`; to take a page down, delete its row.

**Files** in the sidebar lists every file, photo and link in your workspace. **Add files** there keeps a file without starting a chat. It lists files from your sessions, once each, and the latest saved synthesis of each session. A synthesis with AI-written text is marked AI, and opening it goes to its session. Deleting one removes it from every message, draft and saved version, and cannot be undone. In a session someone shared with you, you can delete only what you sent.

Models search the web when a question needs it, at most twice a reply, and list the pages they used. Included models search through Amazon Nova and each search counts 10,000 included tokens; set `TANDEM_WEB_SEARCH=on` to turn this on. Connected models use OpenRouter's search, billed to that account.

The privacy notice is `public/privacy.html`; update it when Tandem stores or sends something new. People can delete their account in **Settings**, which removes their data and then their sign-in.

A connected model gets as much of a chat and its files as it can read, up to 1,000,000 characters. Included models get up to 120,000, because every token comes from the person's allowance. When a chat passes about 80,000 characters, the older messages are folded into a short running summary after each round. Models get that summary with the recent messages, and as many of the older ones as fit when they have more room. All messages stay in the session. Prompts and photos for included models go to Amazon Bedrock in the deployment's AWS account. Bedrock does not store them or use them for training. When an included model decides to search the web, the search text it writes goes to AWS AgentCore Web Search in the same account. Sessions are saved to the server.

## Implementation and hosting

- `core/` contains the TypeScript runner, test-only simulation adapter and prompt budget. The runner has no React dependency.
- `src/` contains the React and Vite client, Radix dialog and button primitives, Lucide controls, LobeHub model logos, CodeMirror editor and Markdown rendering.
- `server/` contains the Hono API, Drizzle queries, the Bedrock catalogue and streaming relay (`bedrock.ts`), the OpenRouter OAuth flow and the Node entry point. `migrations/` contains the ordered Postgres migrations. The tables live in a private `tandem` schema that only the API server reaches, through `@aws-amplifygen3/db-js`.
- The app deploys to AWS Amplify Gen 3 with `aws amplifygen3 deploy`. `amplify.jsonc` builds with the Node.js adapter: requests under `/api` run `build/server/node.js` and everything else is served from `build/client`. Connect Bedrock once with `aws amplifygen3 integration connect bedrock --name models --app tandem --env preview --env production`. Without `--arn` it covers every model in the catalogue and sets `BEDROCK_REGION`.
- `TANDEM_MODELS` (comma-separated catalogue IDs) changes the included models. For example, add `anthropic/claude-sonnet-5.5` or `openai/gpt-5.5` once Bedrock grants them to the account. Call a new model once in the Bedrock console first, since Marketplace models subscribe on their first call. `TANDEM_USER_TOKENS` (default 1,000,000) sets each person's one-time allowance and `TANDEM_GLOBAL_DAILY_TOKENS` (default 6,000,000) caps all users together each day. Setting either to 0 turns the included models off.
- **Integrations → Models → Explore** lists the AIs. Each has a page with its models and the ways to connect it: an OpenRouter account, or an API key for OpenAI, Anthropic, Google or xAI (`core/providers.ts`, `server/providers.ts`). It needs a stable, randomly generated 32-byte base64 secret named `TANDEM_KEY` in each environment, saved with `aws amplifygen3 var set TANDEM_KEY --secret`. If it is lost or changed, everyone has to connect again. Tandem suggests a $10 limit and no expiry on OpenRouter's page. OpenRouter redirects to `/api/oauth/callback`, where a one-use challenge binds the callback to the owner. The issued key is stored encrypted with AES-GCM.
- People can connect Notion and GitHub, and pick files from Google Drive, under **Integrations → Tools**. A tool can be connected only once its settings exist and `TANDEM_KEY` is set. Every service uses the same return address, `https://<site>/api/tools/callback`. Save IDs as plain variables and secrets with `--secret`:
  - Notion, a public OAuth integration that can read and insert content: `TANDEM_NOTION_ID`, `TANDEM_NOTION_SECRET`.
  - GitHub, a GitHub App with read-only **Contents** and no webhook: `TANDEM_GITHUB_ID` (the client ID), `TANDEM_GITHUB_SECRET`, `TANDEM_GITHUB_APP` (its name in `github.com/apps/<name>`).
  - Google, a web OAuth client with the Drive and Picker APIs on and only the `drive.file` scope: `TANDEM_GOOGLE_ID`, `TANDEM_GOOGLE_SECRET`.

The app currently supports private individual workspaces.
