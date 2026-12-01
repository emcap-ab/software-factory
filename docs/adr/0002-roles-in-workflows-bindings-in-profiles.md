# ADR-0002: Workflows name roles; environment profiles bind roles to runtimes

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29.

## Context
Work has Claude Code and Codex. Personal has Claude Code only. The same workflows must run in both.
Neither provider may be mandatory. Model names drift (`full-stop` pins `gpt-6.2-sol` while Codex
defaults to `gpt-6.1-sol`).

## Decision
Workflow code refers only to roles: `spec`, `plan`, `implement`, `review`, `accept`, `investigate`.
A profile (`profiles/<name>.json`) lists, per role, candidates in preference order:
`{ runtime, model, effort }`, where `runtime` names a T3 provider instance. `prepare` resolves the
bindings once per run from the profile, live availability and the independence rule, and journals them.

## Consequences
- Adding a provider or a second account is configuration: a T3 provider instance and a profile entry.
- Availability comes from T3's provider status cache. If its format changes, `factory doctor` fails
  loudly instead of silently picking nothing.
- Evals compare profiles, so bindings change on evidence.
