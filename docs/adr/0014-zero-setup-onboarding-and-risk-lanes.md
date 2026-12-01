# ADR-0014: Zero-setup repo onboarding and risk-based lanes

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29. Requested by Philip: building things must not be cumbersome or
slow, and new repos must join the same factory easily.

## Decision
- **Onboarding on first use.** `/factory` in a T3 project or `factory start` in a git repo onboards an
  unknown repo on the spot. The factory detects gate commands (package manager and scripts, Makefile,
  pyproject, Cargo, Go, .NET), reads base branch and forge from git, and adds the repo to this
  environment's allowlist. Starting a run is the consent. Nothing is written into the repo.
- **One confirmation, then remembered.** The first run asks "Use these gates?" once. The answer is
  stored in the environment's repo registry (`~/.config/software-factory/repos/<id>.json`). A
  committed `.factory.json` overrides detection.
- **No AGENTS.md required.** Without one, the first run builds a short repo map, caches it locally, and
  offers an AGENTS.md as a separate suggestion.
- **Lanes.** The planner proposes a size; fixed rules pick the lane. Fast lane: few files, no new
  interface, no sensitive or verification-sensitive paths. It merges plan and implement into one
  session, runs gates and one independent review, and lets the judge check criteria against gate
  output. Everything else, and anything sensitive, takes the full lane with hidden acceptance checks.
- Independent review is in both lanes.

## Consequences
- The amended ADR-0013 rule "gates come from the base commit" now means: from the base commit's
  `.factory.json` if present, else from the environment's confirmed registry entry.
- Fast-lane target: under 15 minutes end to end for a small change. Measured by run records.
