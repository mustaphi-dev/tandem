## 2027-01-01 17:12 UTC | builder | GHSA-fcm3-9rjf-cw47 | done
- Did: Leave picture and source tags out of Markdown.
- Verified (command and result): all tests, 886 of 886, and typecheck. A new test has the tag on one line and across lines, and checks that an own picture still shows. It fails without the fix.
- Not verified: The live database and a real second person. CI does not run in a private fork, so the tests ran on my machine.
- Next: owner merges.
- Problems seen (for the improver): none.
