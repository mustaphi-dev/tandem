# 0065: More files in a message, and longer ones

Status: accepted
Date: 2027-01-01

Replaces the limits on files in ADR-0024 and the limit of 6 files a message in ADR-0045.

## Context

A message took 6 files and Shared context 4. A text, PDF or Word file kept its first 50,000 characters. A file too long for a prompt was cut, and models were not told that they read only its start (#315).

## Decision

**What we can carry decides, not a count.** A message and Shared context together hold up to 20 photos and about 5 MB of text. The host accepts 6 MB in one request, so more could not be saved. One file holds up to 1,000,000 characters and 50 MB; a longer one keeps its start and is named "Start of …".

**A file too long for a prompt is given in parts.** Models get its start, its end, the parts that share the most words with the question, and parts spread over the rest. Gaps are marked, and the model is told that it does not have the whole file. Nothing is stored or sent elsewhere to do this.

**Photos fit the request.** They are saved up to four at a time. When those for one reply are too big together, smaller copies are sent.

**Each model gets what it accepts.** Mistral's models refuse more than 8 photos. A message with more goes to a model that can read them all.

**Linked repositories and pages.** A question can use 10 links and open 12 files from a repository, up from 4 and 6.

**A message shows three photos on one line and three files on the next.** The rest open in a dialog.

## Consequences

- Parts are chosen by words. A question in another language than the file, or with other words, gets the start, the end and the spread parts only.
- The text of files is loaded with the workspace. Load it when a session opens if workspaces become slow to open.

## Alternatives

- Search by meaning with an embedding model: better matches, but a new service, stored vectors and a cost for every file. Worth it if word matching proves too weak.
- Upload files straight to storage, past the 6 MB: needed only for files larger than this.
