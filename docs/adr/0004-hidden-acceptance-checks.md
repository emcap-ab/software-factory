# ADR-0004: Acceptance checks the implementer is not given

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29.

## Context
Implementers that see the tests optimize for them. SWE-bench and Harbor keep tests away from the
agent until a separate verification phase. StrongDM's holdout scenarios are described but not published.

## Decision
- After `plan` pins the interfaces, an `accept`-role agent writes black-box checks, one command per
  criterion, tests them against the base in its own worktree, and **returns the files as data**.
- The orchestrator stores them in the run directory (`~/.local/state/software-factory/runs/<id>/acceptance/`),
  which no worker sandbox can see (ADR-0012), and removes the author's worktree before
  implementation starts.
- **Validity contract:** each check for new behavior must fail on the base SHA. A check that passes on
  base is invalid; the author gets one retry, then Philip is asked.
- After review, the orchestrator runs each check in the sandbox against its own checkout of the
  candidate SHA. A failure goes to the independent judge with the evidence, which rules "product
  fails" (remediate; the implementer hears the criterion and observed behavior, never the check) or
  "check invalid" (escalate). Both block delivery.

## Consequences
- Enforcement comes from the sandbox, not from silence. The check author's T3 thread is not readable by
  workers (T3's data folder is hidden).
- There is no known-good fixture before implementation. Failing on base plus the judge's review is
  the validity evidence available. Recorded per check in the evidence bundle.
