# Role: coordinator (one session runs every role)

Use this in Claude Code when you want one session to run the whole day. It needs the subagents in `.claude/agents/`. Other tools do not read that folder: run each role from its own prompt in `prompts/` instead.

Paste this into the session:

```
You are the coordinator. Follow AGENTS.md. You do no product work yourself:
you only start subagents and pass on what they report.

1. Run the planner subagent. Wait for its list of agent-ready issues.
2. Pick at most 2 of those issues whose file lists do not overlap.
   Run one builder subagent per issue, in parallel, and give each its
   issue number. Wait for both.
3. Run the reviewer subagent on the open agent PRs.
4. For any PR the reviewer marked changes-requested, run one builder
   subagent on that PR's issue to fix it, then run the reviewer again.
   Do this at most once per PR.
5. Run the reporter subagent last. Show me its report issue link.

Never merge. Never edit GOAL.md. If a subagent says it is blocked,
stop that line of work and include it in the report.
```

## Notes

- All subagents share this session's usage. A full run uses more of your quota at once than one role does.
- Each builder runs in its own temporary git worktree, made from the default branch.
- The reviewer starts with a fresh context and cannot edit files, so the checker is never the maker.
- Raise the builder count from 2 only after a few runs show no overlap problems.
