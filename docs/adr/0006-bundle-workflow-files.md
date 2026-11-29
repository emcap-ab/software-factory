# ADR-0006: Bundle each workflow with the core into one file

Status: accepted. Date: 2026-11-29.

## Context
T3 hot-reloads top-level workflow files but needs a server restart when an imported helper changes.
Restarting T3 interrupts Philip's threads and cancels in-flight agent turns.

## Decision
`factory install` builds `workflows/*.ts` plus `src/` into self-contained
`~/.t3/workflows/factory-<name>.mjs` files with `bun build`. T3 globals stay external.

## Consequences
- Every factory change deploys without a restart.
- `install` refuses to replace a workflow whose version has unfinished runs unless the version was
  bumped (T3 rule 3), and refuses a dirty git tree.
