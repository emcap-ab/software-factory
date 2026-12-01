# ADR-0003: Independence rule for review and acceptance

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29.

## Context
Agents must not approve their own work. Self-evaluation is unreliable (Anthropic harness posts;
`docs/research/factories.md` item 8). Personal has one provider.

## Decision
- `review` and `accept` always run in a fresh session (a new T3 thread) with their own brief.
- They prefer a candidate whose provider differs from the bound implementer. If none is available,
  the run proceeds with `independence: "session"` and records it.
- The implementer's thread is continued only for remediation, never for judging.
- Completion is computed by the workflow from gate results, review findings and AC verdicts.

## Consequences
Cross-provider review on Work, session-level independence on Personal, both visible in run records,
so `factory report` can compare their defect escape rates over time.
