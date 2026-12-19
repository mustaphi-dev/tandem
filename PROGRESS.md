# Progress log

Every agent appends one entry per run. Newest at the bottom. Keep entries short.

Format:

```
## YYYY-MM-DD HH:MM UTC | <role> | issue #<n> | <status: done | partial | blocked | failed>
- Did:
- Verified (command and result):
- Not verified:
- Next:
- Problems seen (for the improver):
```

---

## 2026-12-19 10:07 UTC | builder | issue #8 | done
- Did: removed `developer()` gate; one-click "Connect OpenRouter" with default names (OpenRouter, OpenRouter 2…); recipient/billing sentence; disconnect notice with openrouter.ai/keys link; ADR 0002; tests.
- Verified (command and result): `npm test` 186/186 pass (includes the 2 new tests); `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed; `npm run build` ok, client bundle has "Connect OpenRouter" and no `tandem.dev`.
- Not verified: live OAuth round trip against openrouter.ai; full app run (needs Amplify local backend); disconnect notice rendering (state only reachable by clicking).
- Next: review; rebuild `docs/INTERVIEW.md` and fix README line 59 (both outside this issue's file list).
- Problems seen (for the improver): AGENTS.md §6 requires an INTERVIEW.md rebuild when an ADR changes, but planner issues do not list `docs/INTERVIEW.md` in Files. Prettier has no config and 75 files fail `prettier --check` on main, so it cannot be used as a gate.
