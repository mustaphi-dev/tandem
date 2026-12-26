# ADR-0019: Attach public GitHub files by link

- Status: proposed
- Date: 2026-12-26
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #124

## Context

The owner asked for Integrations to have two parts, tools such as GitHub and models. Google Drive files could already be attached by link. Nothing connected to GitHub. The owner then said Tools must be for linking accounts, added later, and must not send people to the chat. `GOAL.md` puts tool-using agents and developer features outside version 1, so this only brings a file into a message, the way Drive does.

## Options considered

1. **Public files by link**: the server downloads one file from GitHub's file host. Pros: works now, no account, no token to store. Cons: no private repositories, folders, issues or pull requests.
2. **A GitHub App with sign-in**: Pros: private repositories and search. Cons: needs an app registered by the owner, a client secret, stored tokens and a permissions screen.
3. **Do nothing**: GitHub files have to be downloaded and uploaded by hand.

## Decision

Attach public files by link, through `POST /api/github` in `server/github.ts`. A link to a repository attaches its README. It is offered in the message box's + menu, and a file or repository link pasted on its own into the box is attached the same way. The Tools page lists GitHub and Google Drive as accounts that can't be linked yet.

## Why

It brings public GitHub files into a message with no new secret or stored credential. Option 2 is what the Tools page is for, and needs its own ADR.

## Consequences

- Good: GitHub and Drive share one form, one route shape and one size limit.
- Bad, and accepted: private links are refused. GitHub limits anonymous downloads, and all Tandem users share the server's address.
- Attachments also accept more code file types (`.tsx`, `.go`, `.rs` and others), from GitHub or from a device.
- Follow-up work: account linking for GitHub and Google Drive (option 2).

## Security and UK compliance impact

The route needs a signed-in, same-origin request. The host is fixed to `raw.githubusercontent.com`, redirects are refused, tokens in a pasted link are dropped, and the download stops at the size limit. GitHub receives the file's address and the server's IP address, and nothing about the person. File text reaches the models only when the person sends the message, as with any attachment.

## How we will know it was right

`tests/github.test.mjs` passes. Revisit if people paste private links often, or if GitHub rate limits show up as "GitHub is busy".
