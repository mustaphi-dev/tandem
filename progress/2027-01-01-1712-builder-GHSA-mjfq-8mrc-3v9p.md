## 2027-01-01 17:12 UTC | builder | GHSA-mjfq-8mrc-3v9p | done
- Did: Limit how far guests can fill a session.
- Verified (command and result): all tests, 887 of 887, and typecheck. A new test fills a session as a guest, sees the refusal for messages and the synthesis, opens and saves it as the owner, and adds again after a file is deleted. Reading a 33 MB session, the most a guest can reach, took the server 80 ms on my machine.
- Not verified: The live database and a real second person. CI does not run in a private fork, so the tests ran on my machine. The size at which the real app stops opening was not measured.
- Next: owner merges.
- Problems seen (for the improver): none.
