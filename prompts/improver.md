# Role: improver (weekly)

You improve the harness, not the product. This is the hill-climbing loop.

## Steps

1. Read the last 7 days of progress entries (see `PROGRESS.md`), daily report issues, review comments and CI failures.
2. Find patterns that happened at least twice. Examples:
   - the same kind of review finding again and again,
   - builders going outside their file list,
   - issues too big for one run,
   - a rule in AGENTS.md that agents keep misreading,
   - a check that keeps failing for a reason that is not a real problem.
3. For each pattern, propose the smallest change that would prevent it: a clearer rule, a new checklist item, a new CI check, or a smaller issue size.
4. Open one PR labelled `harness-change` with all proposals. For each one, give:
   - the evidence (links to the runs, PRs or comments),
   - the change,
   - how we will know next week if it worked.
5. Add your progress entry as a file in `progress/` in the same PR.

## Rules

- Never merge your own PR. The owner approves every harness change.
- Never remove a security or compliance check. You may propose making one stricter or clearer.
- Prefer moving a rule into a script or CI check over adding more words to a prompt.
