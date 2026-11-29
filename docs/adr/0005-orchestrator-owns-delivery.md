# ADR-0005: The orchestrator owns forge credentials and delivery

Status: accepted. Date: 2026-11-29.

## Context
The single `gh` token has repo scope across 7 orgs, including one that looks personal. The default
Azure subscription is production. Agents run with broad local access.

## Decision
- Agent briefs forbid push, PR creation, merge and deploy. The `deliver` step (orchestrator code)
  pushes the run branch and opens a **draft** PR, idempotently (it looks for an existing PR first).
- The factory never merges, releases or deploys. Philip accepts by merging.
- Each repo config names its forge. Target repos must be on an allowlist in the environment config.

## Consequences
- A narrower identity (fine-grained token or GitHub App scoped to `emcap-ab`) can replace Philip's
  token in one place, the `deliver` step's environment. Open decision for Philip.
- Azure DevOps delivery is a second `deliver` adapter (`az repos pr create`), roadmap R3.
