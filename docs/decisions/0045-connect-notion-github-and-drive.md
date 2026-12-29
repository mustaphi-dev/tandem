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
- **Google Drive stays linked, for the picked files only.** Google's picker opens from its sign-in page. The scope is
  `drive.file`, which Google lists as non-sensitive, so Tandem cannot see anything else in the Drive. The refresh token is
  sealed like the others and kept with the IDs of the latest 20 picked files, so they can be attached again without Google's
  window. Picking more opens it. Disconnect asks Google to cancel the access. The first version dropped the access after each
  pick; the owner found a Connect that never became Disconnect confusing (2026-12-29).
- **Waiting for a sign-in can always be cancelled.** Closing the Notion, GitHub or OpenRouter window also ends the wait. Google can report an open window as closed, so there only Cancel does. Someone who finishes after cancelling is still connected, and sees it when they return.
- **A connected repository or page shows as a small label on the message box's top edge, not as a file.** It stays in use for later messages until the person removes it there; the session keeps when they did. At most the four newest are read per message.
- **A repository or Notion page is attached as a link, not a copy.** For each message, Tandem reads what it needs at that moment
  and gives it to every model in the round. In a repository, Mistral Large 3 first chooses up to 6 files from the list of paths.
  Code opens only listed paths. The text is not saved with the session.
- **The person chooses the repository or page.** Only links in that person's own messages are read, with their own account, so
  nobody else in a shared session can choose what it opens.
- **Models prepare text for Notion; a person saves it.** When Notion is in play, a small included model first reads the person's
  message, never the page, and decides: add to a page, new page, change something there, or nothing. For the first two, each
  model's whole reply is the text, shown on a card. Only the person who asked can click to save it, with their own account.
  Models never get a Notion tool, so text hidden in a page cannot make them write.
- **Only adding.** Notion's permission for adding text also allows rewriting a page. Tandem's code sends only "insert at the end"
  and "create page", and has no route for anything else.

## Alternatives

- `drive.readonly`: could search the whole Drive, but it is a restricted scope that needs Google's review.
- Google's JavaScript picker: needs its script in the page, a public API key and an access token in the browser.
- Giving each model tools to browse a repository: it could follow code further, but OpenRouter models would need a second tool
  loop on our server, every model in a round would repeat the reading, and small models use tools unreliably.
- One instruction for recognising the request, marking the text and staying honest: tried on 6 models, 52 of 66 right, and Mistral
  and DeepSeek said they had deleted a line. The separate check got 66 of 66.
- MCP servers: useful if models should act by themselves later. More to build, and every action would need its own approval.

## Consequences

- The owner registers an app with each service. Without its settings a tool is listed without a Connect button.
- Attached content goes to the models in the session, as any file does. Someone with a model account that allows training would
  send it there too. Google's user data policy limits such use, so check it before opening Drive to the public.
- If `TANDEM_KEY` leaks with the database, stored Notion and GitHub access can be read until it is cancelled.
- Choosing files costs about 3,500 included tokens a message for a repository of 370 files, and about a second. One pass can miss a
  file, so models are told what they did not read.
- Limits: 6 files a message, 2 linked repositories or pages, 100 repositories per account from 10 accounts, 100 files shown per search, 50 Notion pages per search, 15 MB per file.
- Text goes to the end of a page or into a new one, without images. The owner must allow "Update content" in Notion's settings.

## How we will know it was right

People attach from a tool instead of downloading and uploading.

## Amendment, 2026-12-29 (#234)

- A renewal token works once, so one request renews and the others wait for it. It marks the stored access first (`renewing`). Another request takes over after 25 seconds if the first never finished. If the first finishes after all, its new access is stored. If the first meets an outage, the ones that waited fail with it.
- Renewed access replaces only the access it was renewed from. If the person disconnected meanwhile, nothing is stored and Tandem cancels the new access at the service.
- Disconnecting cancels the access that was removed from the database, not a copy read earlier.
- If connecting fails after the person approved, Tandem cancels the access, unless the tool is connected by then, or the database cannot say: GitHub and Google cancel everything at once, which would end the working connection too.
- A repository's file list says when it is not complete. Models are told so, also when only part of it fits in what they read.
