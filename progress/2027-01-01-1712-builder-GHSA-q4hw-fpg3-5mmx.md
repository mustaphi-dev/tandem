## 2027-01-01 17:12 UTC | builder | GHSA-q4hw-fpg3-5mmx | done
- Did: Delete a guest's stored photo with their message.
- Verified (command and result): all tests, 888 of 888, and typecheck. A new test deletes as a guest, tries to delete other people's photos by naming them, and checks what opens afterwards. It fails without the fix. The script has a test for what it removes and what it leaves.
- Not verified: The live database and a real second person. CI does not run in a private fork, so the tests ran on my machine. The script has not been run on preview or production.
- Next: owner merges.
- Problems seen (for the improver): none.
