# ADR-0044: Colour code in replies with highlight.js

Status: accepted, 2026-12-28 (#202)

## Context

Models often reply with code. Tandem showed it in one colour, wrapped long lines and had no copy button. The owner asked for
code and similar output to be well presented.

## Decision

- Add `highlight.js` 11.13.0 (BSD-3-Clause, no dependencies, released 2026-12-15, no known vulnerabilities in OSV on 2026-12-28).
- Use its common set of languages, in its own download that is fetched the first time a reply has code with a language. It never
  slows the landing page.
- Colour only when the model names the language. Guessing is often wrong.
- Its output is inserted as HTML. It escapes the code and adds only `span` tags; `tests/markup.test.mjs` checks that.

## Alternatives

- `rehype-highlight`: the same highlighter through two more packages, last released in 2025, and it cannot load later.
- `shiki`: closer to VS Code's colours, but much larger.

## Consequences

If the download fails, code shows in one colour and still copies. Maths written as LaTeX is still shown as plain text.
