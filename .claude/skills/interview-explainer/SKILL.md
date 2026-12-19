---
name: interview-explainer
description: Rebuild docs/INTERVIEW.md from the ADRs and the code so the owner can explain every architecture and design decision in a technical interview. Use whenever an ADR is added or changed, and when asked to prepare for an interview about the project.
---

# Interview explainer

The owner must be able to explain every important decision in this project to an interviewer, in plain words, including why the alternatives were rejected.

## Steps

1. Read every ADR in `docs/decisions/` on `origin/main` that is `accepted`. ADRs in open PRs are not accepted yet; leave them out.
2. For each one, find where the decision lives in the code. Record file paths.
3. Rewrite `docs/INTERVIEW.md` using the format below. Replace the whole file each time. Keep ADR order.
4. Check every code path you cite exists. Check every claim against the ADR. Do not add reasons the ADR does not give. If the ADR is missing a reason an interviewer would ask about, add it to "Gaps" at the end instead of inventing one.

## Writing rules

- Simple sentences. No jargon without a one-line explanation.
- Explain it as if to a smart person who has not seen the code.
- Short answers. An interview answer is 30 to 60 seconds of speech.

## Format for docs/INTERVIEW.md

```
# <Project>: design decisions explained

## System in one paragraph
What it does, the main parts, and how a request flows through them.

## Decision: <title> (ADR-NNNN)
**What we did:** one or two sentences.
**Why:** the main reasons, in plain words.
**What we rejected and why:** each alternative in one line.
**Trade-offs we accepted:** what this costs us.
**Security angle:** what attack or failure this protects against, if any.
**Where in the code:** paths.

**Likely interview questions:**
1. Q: ... A: ...
2. Q: ... A: ...
3. Q: "What would you change at 100x the users?" A: ...

## Gaps
Questions an interviewer could ask that the ADRs do not answer yet.
```

## Example (cookies)

**What we did:** the session ID is in a cookie set with `HttpOnly`, `Secure` and `SameSite=Lax`. Session data lives in Redis, not on the app server.

**Why:** `HttpOnly` stops page scripts reading the cookie, so an XSS bug cannot steal the session. `Secure` means it is only sent over HTTPS. `SameSite=Lax` blocks most cross-site request forgery while still allowing normal links into the site. Redis means any server can handle any request, so a second server does not log people out.

**What we rejected:** a token in localStorage, because any script on the page can read it.
