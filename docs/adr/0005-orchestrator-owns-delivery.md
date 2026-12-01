# ADR-0005: The orchestrator owns forge credentials and delivery

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29.

## Context
The single `gh` token has repo scope across 7 orgs, including one that looks personal. The default
Azure subscription is production. Agents run with broad local access.

## Decision
- Agent briefs forbid push, PR creation, merge and deploy, and the sandbox removes the credentials.
- Delivery is two journaled steps. `push` sends `<sha>:refs/heads/factory/<slug>-<run8>`; on retry it
  reads the remote ref first: same SHA means done, a different SHA stops the run. `pr` finds or creates
  the **draft** PR for that head branch, then verifies its head SHA. Destination (forge, remote, repo
  slug, base) comes from the environment config allowlist, never from an agent.
- The factory never merges, releases or deploys. Philip accepts by merging.
- Each repo config names its forge. Target repos must be on an allowlist in the environment config.

## Consequences
- A narrower identity (fine-grained token or GitHub App scoped to `emcap-ab`) can replace Philip's
  token in one place, the `deliver` step's environment. Open decision for Philip.
- Azure DevOps delivery is a second `deliver` adapter (`az repos pr create`), roadmap R3.
