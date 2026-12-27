# ADR-0029: OpenRouter connections for everyone

- Status: proposed
- Date: 2026-12-27
- Deciders: owner (chose the limit and expiry, set the key), builder (Claude Code)
- Issue: #8, #10

## Context

Connecting an OpenRouter account worked only in development. Everyone else was limited to the included models, so Claude, Gemini and Grok could not be used. PR #16 (its ADR-0002) proposed opening it, on screens that have since been redesigned. This record replaces that proposal.

## Options considered

1. **Open the existing sign-in, keys sealed on the server under one `TANDEM_KEY`.** Already built and tested. One secret protects every key, and it cannot be rotated yet.
2. **Seal keys with AWS KMS.** Rotation and audit built in. New infrastructure before anyone has connected.
3. **Keep the key in the browser.** Any script on the page could read it, and it would not follow the person to another device.
4. **Do nothing.**

## Decision

Option 1. The account needs no name. OpenRouter's page is prefilled with a $10 limit and no expiry, and people can change both there. The return address is the browser's `Origin`, because Amplify calls the server on an internal address. The request check already refuses other sites. Replies on a person's own account can be up to 8,000 tokens and syntheses 16,000, since models that think first ran out at 1,500.

## Consequences

- Good: any OpenRouter model, paid by the person who uses it. A leaked key can spend at most its limit.
- Bad, and accepted: losing or changing `TANDEM_KEY` makes everyone connect again. If it leaks together with the database, every stored key can be read. With no expiry, a key lasts until the person deletes it on OpenRouter.
- Follow-up work: key rotation before launch, the privacy notice (#20), no prompt limit on own accounts (#154).

## Security and UK compliance impact

One encrypted credential per connection, kept until the person disconnects or OpenRouter rejects it. Prompts and files go to OpenRouter and the model's provider, which is new for most users. The screen says so before connecting. A privacy notice that names them is still required before real users.

## How we will know it was right

People who run out of included tokens connect and carry on. Move to KMS on any suspected leak.
