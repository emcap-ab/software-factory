# ADR-0006: Bundle each workflow with the core into one file

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29.

## Context
T3 hot-reloads top-level workflow files but needs a server restart when an imported helper changes.
Restarting T3 interrupts Philip's threads and cancels in-flight agent turns.

## Decision
`factory install` builds `workflows/*.ts` plus `src/` into self-contained
`~/.t3/workflows/factory-<name>.mjs` files with `bun build`. T3 globals stay external.

## Consequences
- Every factory change deploys without a restart.
- In v1, `install` refuses while any factory run is unfinished (running, waiting or paused), because T3
  needs the old body for those runs (review finding 8). It also refuses a dirty git tree.
