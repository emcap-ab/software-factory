# ADR-0001: T3 Code workflows are the orchestration substrate

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted (pending Philip enabling workflows on the main server). Date: 2026-11-29.

## Context
The factory needs durable runs, explicit state, timeouts, retries, cancel/pause/resume, human gates,
concurrency caps and agent execution in isolated worktrees. T3 Code must stay the interactive interface.
Candidates: T3's built-in engine (v0.1.13), DBOS on the system Postgres, Absurd, Hatchet, Temporal,
an OSS orchestrator (Symphony, Gas Town, Vibe Kanban, ...).

## Decision
Use T3's workflow engine. Factory logic that is not T3-specific lives in `src/` behind `src/t3.ts`,
so a move to DBOS (the ranked fallback) replaces one module and the workflow bindings, not the core.

## Evidence
- Engine capabilities: `docs/research/t3-code.md` sections 1.2 to 1.5.
- Spike on an isolated T3 server: gate step, typed agent output, cross-provider worktree handoff,
  question surviving restart with no re-run (`spikes/t3-workflow-spike.ts`; `.audit/decisions.tsv`).
- OSS orchestrators lack Azure DevOps or replace T3: `docs/research/orchestration.md`.

## Consequences
- Runs, questions and agent threads appear in T3's Workflows page and thread list. No new UI.
- Risk: the engine was first committed on 2026-11-23. API and storage may change. Mitigations: pin
  the T3 version the factory was verified on in `factory doctor`, keep T3 calls in one module, and
  re-run the smoke eval after every T3 update.
- Risk: a T3 restart cancels in-flight agent turns (spike, run 5558919c). Every agent step uses
  `agent.try` with numbered attempts and a retry cap.
- Runs only advance while that T3 server is up. Acceptable: it runs as a systemd user service.
- Workflow files execute inside the T3 server. Only `factory install` writes them, from a clean,
  reviewed tree. Workers cannot reach the workflow folder (ADR-0012).
