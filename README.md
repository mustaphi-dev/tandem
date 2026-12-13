# Tandem

A private workspace for working with multiple AI models. Start a session, choose participants and responsibilities, then turn the conversation into a versioned Markdown document.

## Run locally

Use Node.js 24, npm, Docker and the AWS CLI with the Amplify Gen 3 commands. Run these commands from the repository root.

```sh
npm ci
aws amplifygen3 local run
```

`local run` starts the local backend (Postgres, sign-in and the Data API) in Docker, applies `migrations/` and starts the Vite dev server on [localhost:5173](http://localhost:5173/). The dev server mounts the API under `/api` and stores the OpenRouter encryption key under `.local/`.

```sh
npm run typecheck
npm test
npm run build
```

The tests run the migrations against an in-process Postgres (PGlite) and mock provider responses. `npm run build` writes the client to `build/client` and the API server to `build/server/node.js`.

## Get started

Create an account with your email and a password of at least 10 characters, or sign in from the landing page. **Forgot password?** emails a one-hour reset link. An idea typed on the landing page before signing in opens as your first session.

1. A new account starts with no saved models or conversations. Open **Integrations** to configure a model.
2. For live models, choose **Accounts → Connect with OpenRouter**. Name the account and approve access on OpenRouter. Review the suggested $1 key limit and one-day expiry there. API usage is billed separately from chat subscriptions. Direct provider logins are not supported.
3. Choose an account in **Explore**, choose a model, and save its mention name and default role. Use distinct handles for personal and work accounts. Only saved models from connected accounts appear in mentions. Earlier simulated replies keep their labels in history.
4. Pick one or more saved models below the composer or type `@`. Named mentions attach configured models to the session and address only those models for that turn. `@all` reaches everyone in the session. A missing or disconnected model must be configured or reconnected before it can reply.
5. Use **Model roles** to set responsibilities and speaking order. Save the brief under **Shared context**. The first message only supplies a session title. Co-create, Handoff and Critique run sequentially. Parallel gives everyone the same starting transcript. A failed reply is marked in place and excluded from later prompts.
6. **Create synthesis** combines takeaways locally. **Update synthesis** adds new takeaways and changes to the brief, keeping earlier edits. The arrow beside the button lets you choose a model to write a draft or rebuild from the conversation. Use the pencil to edit or preview Markdown and version history to restore a previous draft.

In **Synthesis → Edit**, select text and use the formatting bar. Bold and italic also support Cmd/Ctrl+B and Cmd/Ctrl+I. **Insert image** places an image at the cursor. Click an inline image to edit its Markdown or delete it. **Add cover** places a wide image above the title. You can also paste or drop an inline image. PNG, JPEG and WebP files up to 15 MB are resized and re-encoded before storage. Preview checks the layout and Save changes creates a version.

Uploaded files are private to the session owner. Markdown downloads embed images and workspace backups include uploaded files. Model prompts can include the image description and relative Markdown reference. They do not include the uploaded bytes.

Use Command on macOS or Control elsewhere with Shift and **1** for the sidebar, **2** for synthesis or **0** for both. Command or Control with **K** opens and focuses session search. Press it again to close search. Command or Control with **S** saves an open draft.

## Storage and privacy

The API verifies the Amplify sign-in JWT on every request and scopes all data to that user. Each user has separate sessions, messages, versions and provider credentials. Image requests from the page carry the same short-lived token in a cookie limited to `/api` and to reads. Writes are debounced per record, with append-only turns and versions. Each transaction checks a revision. If two tabs change the same session, download the unsynced copy before reloading. There is no automatic merge or real-time shared editing.

Open **Settings** from the sidebar to edit your name, chat text size and timestamps. Enter sends a message and Shift+Enter adds a line. Choose a default collaboration mode and synthesis format for new sessions. Use **Model accounts** to manage connections and **Sign out** to end the session on this device.

**Settings → Download workspace** exports a JSON snapshot of the current workspace including draft text, conversation history, versions, account labels and model profiles. It excludes keys and sign-in challenges. Treat the download as private. The separate conversation importer accepts transcripts and supported exports, not whole workspace backups.

For live requests, the confirmation dialog shows input length and available per-token rates. A later speaker's prompt can grow as earlier speakers finish. Tandem limits each prompt to 24,000 UTF-16 code units. The model, prompt and authorization are sent to OpenRouter. Review any sensitive material before confirming. Sessions are saved to the server.

## Implementation and hosting

- `core/` contains the TypeScript runner, test-only simulation adapter and prompt budget. The runner has no React dependency.
- `src/` contains the React and Vite client, Radix dialog and button primitives, Lucide controls, LobeHub model logos, CodeMirror editor, Markdown rendering and transcript importer.
- `server/` contains the Hono API, Drizzle queries, OAuth PKCE flow and the Node entry point. `migrations/` contains the ordered Postgres migrations. The tables live in a private `tandem` schema that only the API server reaches, through `@aws-amplifygen3/db-js`.
- The app deploys to AWS Amplify Gen 3 with `aws amplifygen3 deploy`. `amplify.jsonc` builds with the Node.js adapter: requests under `/api` run `build/server/node.js` and everything else is served from `build/client`. OpenRouter accounts need a stable, randomly generated 32-byte base64 secret named `TANDEM_KEY` in the environment's variables. Replacing the key requires reauthorizing accounts.
- OpenRouter redirects to `/api/oauth/callback` on the same origin. A five-minute, one-use challenge binds the callback to the owner and account. The server exchanges the code and stores the issued key encrypted with AES-GCM. Only the account ID returns to the app. Disconnect removes the local encrypted credential. Revoke the issued key in OpenRouter to disable it at the provider.

The app currently supports private individual workspaces. The provider must still authorize each live account. A passing test run does not validate a specific account's billing, model access or live authorization.
