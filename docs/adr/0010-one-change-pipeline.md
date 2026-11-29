# ADR-0010: One change pipeline with per-kind preludes

Status: accepted. Date: 2026-11-29.

## Decision
Feature, bugfix and refactor share one pipeline body: implement, gates, review loop, acceptance,
deliver. Each kind adds a prelude: feature (spec, plan, hidden checks), bugfix (reproduce with a
regression test proven to fail on base), refactor (behavior baseline on base). Investigate and review
are separate read-only workflows. Techdebt composes the others with `invoke`.

## Consequences
Fewer agents and one place to fix loop logic. A new kind is a new prelude, not a new pipeline.
