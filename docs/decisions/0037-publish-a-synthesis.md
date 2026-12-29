# ADR-0037: Publish a synthesis on its own, and download it as Word or PDF

- Status: proposed
- Date: 2026-12-28
- Deciders: owner (chose a published page, Word and PDF), builder (Claude Code)
- Issue: #183

## Context

A synthesis could be copied, downloaded as Markdown, or made public only together with the whole chat (ADR-0026). The owner wants something publishable.

## Options considered

1. **A copy of the latest saved version in a new table, `tandem.public_documents`.** Same rules as ADR-0026: a random link, a snapshot, off when the owner says so, a Report button.
2. **A kind column on `tandem.public_pages`.** One table, but its unique key would change, and the version now in production could not publish after a rollback.
3. **A live page.** Unfinished edits would be public at once.

For Word: the `docx` package (MIT, about 13 million downloads a week, no known vulnerabilities on 2026-12-28), or writing the file format by hand. For PDF: the browser's print window, or a PDF package of several hundred KB with its own fonts and layout.

## Decision

Option 1, `docx`, and the print window. The page holds the text, title, cover, the owner's first name and whether a model wrote any version. Images are served only while the page is public and only if its text uses them. `docx` is about 60 KB compressed and loads only when someone downloads a Word file.

## Consequences

- Good: the document can be public while the chat stays private, and each link is turned off separately.
- Bad, and accepted: PDF takes one more step, in the browser's print window. Later edits need "Update page".
- Follow-up work: PDF files carry no AI mark; see #61.

## Security and UK compliance impact

- New public user content, so the report route covers it, and the owner's UK risk assessment (#152) must include it.
- The page is deleted with its session or account, and when someone who wrote in that session deletes their account.
- The page has an AI label if a model wrote any version. Word files say it in their details.

## How we will know it was right

People publish documents and don't ask for the chat to be hidden.
