## 2027-01-01 17:12 UTC | builder | GHSA-4j6v-ff63-qhrv | done
- Did: Show outside pictures in the editor as links.
- Verified (command and result): all tests, 887 of 887, and typecheck. In Chrome, with a local server as the outside address: the old version asked it for the picture when the draft opened, the new one did not. A test has eleven ways to write an outside picture, video or style.
- Not verified: The live database and a real second person. CI does not run in a private fork, so the tests ran on my machine. Pasting a picture from a website into the editor can still load it, once, for the person who pastes.
- Next: owner merges.
- Problems seen (for the improver): none.
