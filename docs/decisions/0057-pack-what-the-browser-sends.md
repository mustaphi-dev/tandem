# ADR-0057: The browser packs what it sends

- Status: accepted
- Date: 2026-12-30
- Deciders: owner (chose this option), builder (Claude Code)
- Issue: #270

## Context

The managed AWS firewall reads every request and answers 403 when the text looks like an attack. HTML, SVG and paths such as `/etc/passwd` do. People and models write such code to each other here, so messages were refused, and a session that held some could not be saved. The person saw "Unable to reach Tandem. Retry shortly.", and trying again never helped. Preview and production did the same. The managed rules cannot be changed.

## Options considered

1. **Compress the body with gzip in the browser.** Built into browsers and Node, makes requests smaller, and leaves no readable text.
2. **Our own firewall rules (Web ACL).** Could leave out only the rules that misfire. Needs a paid Amplify plan and someone to maintain it.
3. **Base64.** Also works, but makes a request a third larger, and the host refuses more than 6 MB.
4. **Send only messages with code in another form.** Needs our own list of what the firewall dislikes, and AWS changes its rules.
5. **Do nothing.**

## Decision

Option 1, for every request with a body that goes through `request()` in `src/openrouter.ts`. The server unpacks it (`server/unpack.ts`) after it has checked the sign-in and the origin. Plain JSON still works, for tabs opened before this and for browsers that cannot compress.

- The 8 MB limit counts what comes out, while it is read. A small body that unpacks to a huge one stops there.
- A 403 without a reason from Tandem now says that a firewall blocked it.
- One session the server refuses no longer holds back the others in the save queue. Without a connection, all wait.

## Consequences

- Good: code can be sent, saved and discussed. Requests are smaller.
- Bad, and accepted: the firewall no longer reads the content of these requests. It still checks addresses, headers and known bad senders. Browsers from before 2023 can still be refused.
- Follow-up work: a Content-Security-Policy, as a second layer against scripts. There is none today.

## Security and UK compliance impact

The firewall was a second layer, so the first one was checked on 2026-12-30:

- Markdown from people and models goes through `rehype-sanitize`. Highlighted code is escaped by highlight.js, and equations by KaTeX with `trust` off. These are the only places that insert HTML.
- Links from people and searches must be http or https.
- Queries use parameters. Raw SQL holds only table and column names from the code.
- Every body is checked against a schema or read field by field after it is unpacked, as before.

No new data, processor or cookie.

## How we will know it was right

Nobody sees the firewall message. Revisit if they do, or if the app moves to a paid plan for another reason.
