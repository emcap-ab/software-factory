# ADR-0004: Acceptance checks the implementer is not given

Status: accepted. Date: 2026-11-29.

## Context
Implementers that see the tests optimize for them. SWE-bench and Harbor keep tests away from the
agent until a separate verification phase. StrongDM's holdout scenarios are described but not published.

## Decision
After `plan` pins the interfaces, an `accept`-role agent writes black-box acceptance checks from the
spec and plan into the run directory under `~/.local/state/software-factory/runs/<id>/acceptance/`,
outside every worktree. The implementer's brief does not mention them. After review, the orchestrator
copies them into a throwaway copy of the delivered tree and runs them. On failure the implementer is
told which acceptance criterion failed and the observed behavior, never the check code.

## Consequences
- Honest limit: this is non-disclosure, not enforcement. Agents run as the same Unix user and could
  read the run directory. Enforcement needs a dedicated worker user (roadmap R2).
- Checks can be wrong. A failing check goes to the independent judge with the evidence before it
  counts against the implementer, and a disputed check escalates to Philip.
