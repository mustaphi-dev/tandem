# ADR-0046: Show equations with KaTeX

Status: accepted, 2026-12-29 (#214)

## Context

Models write maths as LaTeX. Tandem showed the raw symbols, and its Markdown cleaning removed the backslashes, so equations in
a synthesis were damaged as well. The owner asked for this to be fixed.

## Decision

- Add `katex` 0.19.4 (MIT, updated 2026-12-27, no known vulnerabilities in OSV on 2026-12-29). Its code, styles and fonts are our
  own files, fetched the first time a page has an equation. The landing page never loads them.
- `core/maths.ts` finds equations before Markdown is parsed: `$$…$$`, `\[…\]`, `\(…\)`, `$…$` and bare `\begin{align}`. Code is
  skipped. A `$` followed by a space, or a closing one followed by a digit, is money.
- KaTeX runs with `trust` off and limits on size and macros, so a reply cannot add links, images or styles through an equation.
  Tests cover this. It also writes MathML, which screen readers use.
- Models are told that Tandem shows LaTeX, and to use it only for maths. Without this, Claude wrote maths as plain text. With it, 15 of 15
  included models that answered wrote equations, and none did so for prices or small talk (2026-12-29).
- Word gets real equations, made from KaTeX's MathML. Notion gets its own equation syntax. The editor shows the LaTeX as code.

## Alternatives

- `remark-math` with `rehype-katex`: does not read `\(…\)` or `\[…\]`, which most of our models use, and pins an older KaTeX.
- MathML alone, for example with `temml`: smaller, but it depends on a maths font that many phones and PCs lack.

## Consequences

An equation shows as text while it is still being written, and when KaTeX does not know a command. In Word, a matrix is written on
one line, because the `docx` package has no matrices. This replaces the last line of ADR-0044.
