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

## 2026-12-19 10:21 UTC | reviewer | PR #13, #15, #16 (issues #8, #9) | done
- Did: independent review of #13 (planner docs), #15 (issue #9, limits API), #16 (issue #8, OpenRouter for everyone). Verdicts: #13 approve (`ready-for-owner`); #15 request changes (`changes-requested`): `server/api.ts:313` GET unlinks a key on OpenRouter 401, against api-and-data "GET never changes anything", low impact, clears with owner acceptance or dropping the unlink; #16 request changes (`changes-requested`): no privacy notice while OpenRouter and model providers become recipients for all users (UK/EU area A FAIL), clears with owner acceptance in the PR or a privacy-notice issue landing first. Reviews posted as COMMENT because GitHub rejects APPROVE/REQUEST_CHANGES on the owner's own PRs (HTTP 422).
- Verified (command and result): fresh detached worktrees; #15 `npm test` 189/189 pass, `npm run typecheck` exit 0; #16 `npm test` 186/186 pass, typecheck exit 0; CI gate success on all three heads. Mutation checks: each of 4 mutations to the #15 route and 2 to #16 made its tests fail. Contrast: dark `#a48bff` on `#151515` 6.71, old `#6846e9` 3.17.
- Not verified: live OpenRouter OAuth or `/api/v1/key`; running app; screen-reader announcement of the #16 disconnect notice; `TANDEM_KEY` in production (#10).
- Next: owner decides on the two blockers and ADR-0002/0003; follow-ups: dark `--accent` token in `src/theme.css`, `README.md:59` stale dev-gate text, privacy notice, rebuild `docs/INTERVIEW.md` after ADRs are accepted.
- Problems seen (for the improver): (1) agents' PRs are opened with the owner's account, so reviewer verdicts can only be COMMENT reviews plus labels; (2) #15 and #16 both add a root `HANDOFF.md` and all PRs append at the same place in `PROGRESS.md`, so every merge after the first conflicts; (3) no security skill in `skills.lock.json` is approved, so none ran; (4) reviewer has no issue or branch, so this entry needs its own PR.

## 2026-12-19 10:40 UTC | reviewer | PR #15 (issue #9) | done
- Did: re-review of PR #15 at fc71fd3 after the owner amended #9 (a 401 must leave the key in place). Verdict: approve. Posted as a COMMENT review, added `ready-for-owner`, and `changes-requested` was already gone. Blocker cleared: `server/api.ts:312-313` no longer unlinks, test 4 asserts the key stays, and ADR-0003 drops the cross-site-delete risk and explains why. Nits for the builder or owner: the PR body still says "401 unlinks", and `PROGRESS.md:26` on the branch says it was rebased, but the rebase was never pushed.
- Verified (command and result): fresh detached worktree, `npm ci` ok, `npm test` 189/189 pass, `npm run typecheck` exit 0. Test 4 against `server/api.ts` from 33422dc fails (actual undefined, expected 'key-work'). CI gate on fc71fd3 succeeded and tested the merge `12d1ac1` (fc71fd3 into 369e408): 189/189 pass. The diff does not overlap with #14's files, so being 2 commits behind is not a real risk.
- Not verified: live OpenRouter `/api/v1/key` and its rate limit. Branch protection settings: the API returns 403, because the private repo is not on GitHub Pro.
- Next: the owner edits the PR #15 body, decides about `needs-rebase` (force-push or merge as it is), and accepts ADR-0003, then rebuilds `docs/INTERVIEW.md`.
- Problems seen (for the improver): a builder that cannot force-push cannot clear `needs-rebase` on its own branch. Either allow `git push --force-with-lease` on `agent/*` branches the agent created, or switch to merging main into the branch. CI does not run `npm run typecheck`.
