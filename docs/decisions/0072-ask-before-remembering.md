# ADR-0072: Ask before this browser remembers preferences

- Status: accepted
- Date: 2027-01-02
- Deciders: owner (asked for accept and reject), builder (Claude Code)
- Issue: to be opened before the pull request

## Context

Tandem has no analytics, ads or trackers. It kept preferences (theme, panel sizes, sort order, paused animation, spoken language) between visits without asking, and downloaded about 40 MB of speech files before anyone recorded (ADR-0058, which left that open).

- UK: [sign-in is strictly necessary, and preferences have their own exception](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-exceptions/), with clear information and a simple way to object. We found no exception that clearly covers the early download.
- EU: [Opinion 04/2012](https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2012/wp194_en.pdf), section 3.6, exempts remembered preferences beyond a session only when the person knows they are kept.

## Options considered

1. **Ask once, with Accept and Reject alike.** One more thing on the first screen.
2. **Only explain it in the privacy notice.** Probably enough in the UK for preferences, less clear in the EU, and not for the download.
3. **Keep nothing between visits.** Nobody is asked, and everyone sets up their screen each time.
4. **Do nothing.**

## Decision

Option 1. Until someone accepts, preferences last for the visit and nothing is downloaded early. Rejecting also deletes what was kept before. The answer itself is kept as `tandem.cookies`. The privacy notice has the same two buttons, so it can be changed at any time.

Sign-in, and what the open tab needs, are not part of the question: they cannot be refused, and the text says so. Speech files are still stored when someone records, because recording needs them.

## Consequences

- Good: both answers do what they say.
- Bad, and accepted: people who used Tandem before are asked too. Who rejects waits for the first recording on a computer, and sets panel sizes again each visit. The theme is also in the account, so it stays.
- Analytics or ads would need their own question. This answer does not cover them.

## Security and UK compliance impact

Less is stored without asking. Not legal advice; ask a lawyer before a public launch.

## How we will know it was right

`tests/remember.test.mjs` fails if something is kept without an answer.
