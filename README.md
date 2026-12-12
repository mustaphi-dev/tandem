# Tandem

A private workspace for one person to work with multiple AI models. Start a session, choose participants and responsibilities, then turn the conversation into a versioned Markdown document.

## Run locally

Use Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The local server uses a single development identity and creates a SQLite database and an encryption key under `.local/`. Keep both files private and together. Keep this server on loopback. It has no user login.

```sh
npm run typecheck
npm test
npm run build
npm run test:worker
npm start
```

The last command runs the built client and Hono API on [localhost](http://127.0.0.1:3000/). The tests use temporary databases and mocked provider responses. The Worker smoke test runs the built bundle against an in-memory SQLite adapter.

## Get started

1. A new workspace opens empty. Choose **Load example** for the Roam brief and simulated replies, or go to **Integrations**.
2. For live models, choose **Accounts → Connect with OpenRouter**. Name the account and approve access on OpenRouter. Review the suggested $1 key limit and one-day expiry there. API usage is billed separately from chat subscriptions. Direct provider logins are not supported.
3. Choose an account in **Explore**, choose a model, and save its mention name and default role. Use distinct handles for personal and work accounts. The **Simulated** catalogue works without API access and generates labeled local examples.
4. Pick one or more saved models below the composer or type `@`. Named mentions attach configured models to the session and address only those models for that turn. `@all` reaches everyone in the session. A missing or disconnected model must be configured or reconnected before it can reply.
5. Use **Model roles** to set responsibilities and speaking order. Save the brief under **Shared context**. The first message only supplies a session title. Co-create, Handoff and Critique run sequentially. Parallel gives everyone the same starting transcript. A failed reply is marked in place and excluded from later prompts.
6. **Create synthesis → Write draft** asks a selected model to edit the last version using the brief and new contributions. **Compile takeaways** produces a local draft without a model call. Use the pencil to edit or preview Markdown and version history to restore a previous draft.

Use Command on macOS or Control elsewhere with Shift and **1** for the sidebar, **2** for synthesis or **0** for both. Command or Control with **K** searches sessions and with **S** saves an open draft.

## Storage and privacy

The private hosted app uses the signed-in site identity. Each user has separate sessions, messages, versions and provider credentials. Writes are debounced per record, with append-only turns and versions. Each transaction checks a revision. If two tabs change the same session, download the unsynced copy before reloading. There is no automatic merge or real-time shared editing.

**Settings → Download workspace** exports a JSON snapshot of the current workspace including draft text, conversation history, versions, account labels and model profiles. It excludes keys and sign-in challenges. Treat the download as private. **Import old workspace** appears when this browser has data from the previous version. It copies those sessions into the private database and leaves the browser copy intact. Reconnect earlier live accounts. The separate conversation importer accepts transcripts and supported exports, not whole workspace backups.

For live requests, the confirmation dialog shows input length and available per-token rates. A later speaker's prompt can grow as earlier speakers finish. Tandem limits each prompt to 24,000 UTF-16 code units. The model, prompt and authorization are sent to OpenRouter. Review any sensitive material before confirming. Simulated replies use local templates. Sessions are saved to the server in either mode.

## Implementation and hosting

- `core/` contains the TypeScript runner, simulation adapter and prompt budget. The runner has no React dependency.
- `src/` contains the React and Vite client, Radix dialog and button primitives, Lucide controls, LobeHub model logos, CodeMirror editor, Markdown rendering and transcript importer.
- `server/` contains the Hono API, Drizzle queries, OAuth PKCE flow, Node adapter and private Worker entry point. `drizzle/` contains ordered SQLite migrations.
- `npm run build` produces `build/client` for Node and a self-contained Worker under `dist/server`. The hosted deployment binds D1 as `DB` and uses a stable, randomly generated 32-byte base64 secret named `TANDEM_KEY`. Keep that value in the host's secret store. Replacing the key requires reauthorizing accounts unless existing credentials are re-encrypted.
- The Worker relies on the private host to authenticate requests, strip untrusted identity headers and supply `oai-authenticated-user-id`. Use a trusted authentication gateway before deploying elsewhere. Apply the migrations before serving requests. The hosted API rejects anonymous requests.
- OpenRouter redirects to `/api/oauth/callback` on the same origin. A five-minute, one-use challenge binds the callback to the owner and account. The server exchanges the code and stores the issued key encrypted with AES-GCM. Only the account ID returns to the app. Disconnect removes the local encrypted credential. Revoke the issued key in OpenRouter to disable it at the provider.

The app currently supports private individual workspaces. The provider must still authorize each live account. A passing test run does not validate a specific account's billing, model access or live authorization.
