# 0061: Check the GitHub links in a reply

Status: accepted
Date: 2026-12-31

## Context

Models give GitHub links from memory, and many lead nowhere. In one of the owner's sessions three of six did. Telling models to look links up first did not help: with real search on, 5 of 37 links were dead before, 4 of 41 with a rule in the prompt, and 3 of 29 with a rule on the search tool.

## Decision

When a reply or a synthesis is finished, our server asks GitHub about each GitHub link in it (`missingOnGitHub`). A link that answers 404 becomes plain text followed by "(link not found)". This happens before the next model or the synthesis reads the reply.

- Only `github.com` is asked, with a `HEAD` request that follows no redirect, carries no sign-in and leaves out the query. No other address can be reached through it.
- At most 20 links per reply are checked, for up to 4 seconds each. If the check fails, the link stays.
- A repository that the person linked or attached is not asked about. A private one also answers 404.
- Links in code are left alone, because they are often examples to fill in.

## Consequences

- GitHub sees the address of a page that a model mentioned, from our server.
- A reply with GitHub links is finished a little later.
- A link that works but shows the wrong project is not caught. Neither are links to other sites: many of them refuse such requests, so a check would remove good links.

## Alternatives

- Check in the browser: GitHub's pages do not allow it, and its API allows 60 requests an hour and would see the person's address.
- Allow only links that a search returned: this would also remove good links that a model knows.

## Amendment, 2027-01-01 (#300)

A GitHub address that stands alone in code marks is checked too. A model put a made-up one there, and it stayed. Commands and code blocks are still left alone.
