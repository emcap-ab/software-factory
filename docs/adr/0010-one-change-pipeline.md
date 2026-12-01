# ADR-0010: One change pipeline with per-kind preludes

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29.

## Decision
Feature, bugfix and refactor share one pipeline body: implement, gates, review loop, acceptance,
deliver. Each kind adds a prelude: feature (spec, plan, hidden checks), bugfix (reproduce with a
regression test proven to fail on base), refactor (behavior baseline on base). Investigate and review
are separate read-only workflows. Techdebt composes the others with `invoke`.

## Sequencing
The feature workflow ships first and alone. Other kinds are added after the slice is proven end to end.

## Consequences
Fewer agents and one place to fix loop logic. A new kind is a new prelude, not a new pipeline.
