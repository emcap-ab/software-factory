# ADR-0008: One install per environment, no cross-environment fallback

Status: accepted. Date: 2026-11-29.

## Decision
Work and Personal each run their own T3 server, factory install, profile, state and credentials.
The shared part is this git repository and nothing else. Workflow code never passes `environment`
to an agent step. If a role has no available candidate, the run asks Philip; it never reaches into
another environment.

## Consequences
Deploying to Personal is: clone this repo there, `factory install --profile personal`, enable T3
workflows. Personal needs its own read access to this repo (open decision: where the remote lives).
