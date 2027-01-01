# 0067: Syntheses name their files, and large saves go in parts

Status: accepted
Date: 2027-01-01

Adds to ADR-0065.

## Context

Shared context holds up to 5 MB of file text. Each synthesis, proposal and open edit stored a full copy of it, and the server takes 8 MB in one request. With 4.5 MB of files, the first synthesis made the save too big. Every retry was refused, and later work in that session was lost on reload (#323).

Messages that waited together had the same problem, for example after working offline or when a temporary session was kept.

## Decision

**A synthesis keeps the names and ids of its files, not their text.** The copy only answers two questions: did Shared context change since, and which format was it. The text stays in the session, once. Copies in the old form still open and compare correctly. When one is edited, the new copy is in the new form.

**A save is filled up to 8,000,000 bytes, and the rest goes in the next one.** Messages go first, then versions, then up to four photos.

**When a message and Shared context don't fit together, the message goes first.** Until the next save, the stored session keeps the Shared context files it had before.

## Consequences

- If the tab closes between two parts, the parts that were not sent are lost. Before, all of it was.
- A synthesis no longer shows what a file said when it was written. Nothing in the app used that.
- Old versions keep their full copy in the database until they are deleted.

## Alternatives

- A hash of Shared context: smaller, but it cannot say the format, and deleting a file would make every synthesis look out of date.
- Upload files straight to storage: larger files become possible, but it needs a new service.
- Raise the 8 MB limit: the host refuses large requests too (ADR-0065).
