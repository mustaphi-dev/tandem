# ADR-0024: Read PDF and Word files in the browser

- Status: proposed
- Date: 2026-12-27
- Deciders: owner, builder (Claude Code)
- Issue: #135

## Context

People could attach only photos and text files. The owner asked for PDF and Word files in the message box and Shared context.

## Options considered

1. **Read them on the person's device and keep only the text.** `pdfjs-dist` for PDF. Word files are ZIPs, which the app already reads for chat exports, so they need no library.
2. **Read them on the server.** Untrusted files would be parsed on our machine, and whole documents would leave the device.
3. **Send the file to the model.** Not every included model accepts documents, and it costs more tokens.
4. **`mammoth` for Word.** Better formatting, but eight more packages for text we strip anyway.

## Decision

Option 1. `pdfjs-dist` is Mozilla's library: Apache-2.0, 67 million downloads a week, released in the last two months, and no known advisory for 6.5.438 on osv.dev (checked 2026-12-27). It loads only when someone attaches a PDF (about 550 kB compressed).

Limits: 20 MB per file, and the first 50,000 characters. A longer document is attached as "Start of …".

## Consequences

- Good: no upload, no server code, no migration. The first page load does not grow.
- Bad, and accepted: scans have no text, so people are told to attach a photo of the page. Layout, headers, footnotes and pictures are lost. Old `.doc` files are not read.
- Follow-up work: some PDFs in Chinese, Japanese or Korean need extra font tables that are not shipped. PDFs behind a Drive or GitHub link are still refused.

## Security and UK compliance impact

A document can hold personal data. Only its text is saved, with the session, like any attached text file. The original file never leaves the device.

## How we will know it was right

People attach documents without errors. Revisit if long PDFs make the page stutter, since they are read on the main thread.
