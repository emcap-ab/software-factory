# ADR-0013: The candidate is an orchestrator-pinned commit

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29.

## Context
The spike trusted agent-reported worktree paths and branch names (review finding 4). Branches move and
uncommitted changes do not transfer between worktrees.

## Decision
After each implement or remediate turn, a `candidate/<n>` step reads the thread's `worktreePath`
from `t3 thread show --json`, requires a clean tree, records `HEAD` and pins it as
`refs/factory/<run>/c<n>` in the repository. It then creates a detached, orchestrator-owned checkout
of that SHA in the run directory. Gates and acceptance run there. Reviewers get a T3 worktree with
`baseRef` = the SHA. Push uses the explicit refspec `<sha>:refs/heads/factory/<slug>-<run8>`, and the
PR step verifies the PR head SHA before reporting success.

## Consequences
Every verdict names the SHA it judged, and `deliverable()` refuses evidence from a different SHA.
