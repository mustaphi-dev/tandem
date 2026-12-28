# ADR-0045: Connect Notion, GitHub and Google Drive

Status: proposed, 2026-12-28 (#208)

## Context

The owner asked for the first three tools on the Tools page to work: Notion, GitHub and Google Drive. Until now Tandem could
read only public Drive and GitHub links.

## Decision

- **Our server signs in with each service** (OAuth, with a one-use state bound to the person, and PKCE where the service
  documents it). No service's script runs in Tandem, and tokens never reach the browser.
- **Notion and GitHub stay linked.** Their tokens go in the existing `accounts` table under `tool:<name>`, sealed with
  `TANDEM_KEY` like OpenRouter keys (ADR-0029). No migration. Disconnecting, or deleting the Tandem account, removes them and
  asks the service to cancel the access.
- **GitHub uses a GitHub App with read-only contents.** An OAuth app's `repo` scope would also allow writing to every repository.
- **Google Drive does not stay linked.** Google's picker opens from its sign-in page and returns only the chosen files. The scope
  is `drive.file`, which Google lists as non-sensitive. No refresh token is requested, and the access is dropped once the files
  are read. Google requires consent for every pick anyway, so keeping it would gain nothing.
- **A repository or Notion page is attached as a link, not a copy.** For each message, Tandem reads what it needs at that moment
  and gives it to every model in the round. In a repository, Mistral Large 3 first chooses up to 6 files from the list of paths.
  Code opens only listed paths. The text is not saved with the session, only the names of what was read.
- **The person chooses the repository or page.** Only links in that person's own messages are read, with their own account, so
  nobody else in a shared session can choose what it opens.

## Alternatives

- `drive.readonly`: could search the whole Drive, but it is a restricted scope that needs Google's review.
- Google's JavaScript picker: needs its script in the page, a public API key and an access token in the browser.
- Giving each model tools to browse a repository: it could follow code further, but OpenRouter models would need a second tool
  loop on our server, every model in a round would repeat the reading, and small models use tools unreliably.
- MCP servers: useful if models should act by themselves later. More to build, and every action would need its own approval.

## Consequences

- The owner registers an app with each service. Without its settings a tool is listed without a Connect button.
- Attached content goes to the models in the session, as any file does. Someone with a model account that allows training would
  send it there too. Google's user data policy limits such use, so check it before opening Drive to the public.
- If `TANDEM_KEY` leaks with the database, stored Notion and GitHub access can be read until it is cancelled.
- Choosing files costs about 3,500 included tokens a message for a repository of 370 files, and about a second. One pass can miss a
  file, so models are told what they did not read.
- Limits: 6 files a message, 2 linked repositories or pages, 100 repositories per account from 10 accounts, 100 files shown per search, 50 Notion pages per search, 15 MB per file.
- Saving to Notion always makes a new page, without images.

## How we will know it was right

People attach from a tool instead of downloading and uploading. Revisit the Drive choice if people pick the same files repeatedly.
