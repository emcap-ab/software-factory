# ADR-0011: Harness in three layers, composed per brief

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29.

## Decision
1. `harness/global/standards.md`: rules that hold in every repo (the 11 policies duplicated today,
   `docs/research/environment.md` section 2.5). About 100 lines.
2. `harness/capabilities/<capability>.md`: what one stage must do and return.
3. The repo's own `AGENTS.md` (and `CLAUDE.md` with `@AGENTS.md`) plus `.factory.json` for gate
   commands, base branch, forge and sensitive paths.
A brief = capability file + global standards + run context. The repo layer is read by the agent from
the worktree, not pasted. Philip's user-level `CLAUDE.md` and `AGENTS.md` are not modified.

## Consequences
No duplication between repos. Agents outside the factory are unaffected unless Philip chooses to
import the global standards into his user-level files.
