# ADR-0015: The factory is a Markdown skill, not a system

Status: accepted. Date: 2026-12-01. Supersedes ADR-0001 to 0007 and ADR-0010 to 0014.

## Context

The first design ran the factory as durable T3 Code workflows backed by a TypeScript core, profiles, a bubblewrap sandbox and installer bundles. Philip rejected two premises of that design:

- T3 Code must not be required. It can be one way in, but the factory must also work from Claude Code, Codex or OpenCode on their own.
- The factory should be a way of working written in Markdown, not a product we build and maintain.

Current practice agrees. Teams put project rules in `AGENTS.md` and repeatable procedures in `SKILL.md` folders, and they add a custom orchestrator only when they need one. Spec Kit, Superpowers and BMAD are all Markdown with little code. Claude Code reads `~/.claude/skills`. Codex reads `~/.agents/skills`. OpenCode reads both. T3 Code runs these CLIs underneath, so it sees the same skills.

## Decision

- The factory is one skill, `skills/factory/`. It holds a `SKILL.md` with the workflow, a reviewer brief (`roles/reviewer.md`) and an `AGENTS.md` template. Installing it means two symlinks.
- Each repository describes itself in its own `AGENTS.md`: the build and test commands, and the sensitive paths. When a repository has no `AGENTS.md`, the factory proposes one as a separate commit.
- Review is independent. A reviewer in a separate session works in a throwaway checkout of the exact commit. It checks the code and every acceptance criterion and writes its own checks. It runs on another provider when one is installed, and otherwise in a fresh session of the same provider. ADR-0003 and ADR-0004 keep their intent in this form.
- Completion needs evidence for the final commit: commands the agent ran, an `APPROVE` from the reviewer, and a `pass` for every criterion. Review stops after three rounds. Without approval by then, the branch is handed over as not verified and the user decides.
- Repository instructions decide commands and conventions. They cannot waive the review, the round limit or the approval rules; a conflict goes to the user.
- Security uses the runtimes' own sandbox and permission settings, not a sandbox of our own.
- ADR-0008 (no cross-environment fallback) and ADR-0009 (no credential proxy) still hold. Their install details are replaced by `README.md`.

## Consequences

- No engine, state store or install step to maintain. A change to the factory is a Markdown edit.
- The agent runs the workflow itself and can skip a step. The separate reviewer and the evidence required for "done" catch most of that. If runs show steps being skipped, add one hook that blocks finishing without a review, and nothing more until evidence shows it is needed.
- Runs do not survive a crashed session automatically. The branch and its commits are the state, and a new session can continue from them.
- Unattended runs (scheduled, overnight or triggered by issues) are out of scope until there is a need for them.
