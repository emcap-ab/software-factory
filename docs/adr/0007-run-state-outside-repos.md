# ADR-0007: Run state and evidence live outside repos, per environment

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29.

## Decision
Durable control state is T3's journal. Factory artifacts (evidence bundle, gate logs, hidden checks,
metrics) live in `~/.local/state/software-factory/`. Nothing is written into target repos except the
run branch. Paths are derived from the run id, so steps are idempotent.

## Consequences
Run artifacts never leak into PRs by accident. Each environment's state stays in that environment.
The PR body carries a summary of the evidence.
