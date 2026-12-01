# ADR-0012: Workers run through sandboxed T3 provider instances

> Superseded by [ADR-0015](0015-markdown-only-factory.md) on 2026-12-01. Kept for history.

Status: accepted. Date: 2026-11-29. Supersedes the "known limit" in the first architecture draft.

## Context
The Codex architecture review (finding 1) showed that same-user workers can read cloud credentials,
write hot-loaded workflow definitions and use T3's local CLI. T3 provider instances accept a
`binaryPath` and a `homePath` (`CLAUDE_CONFIG_DIR` / `CODEX_HOME`). T3 starts Claude once per
session in the worktree, and Codex `app-server` from the server's own directory (probe on the
spike server).

## Decision
- `bin/factory-sandbox` runs a command under bubblewrap with an allowlist: system read-only,
  toolchain read-only, package caches, the worker's runtime home, and the repositories in the
  environment config plus their T3 worktree folders. It drops ssh-agent, D-Bus, the user runtime
  dir and the docker socket, sets no-new-privs, and uses its own PID namespace so cancelled runs
  leave no stray children.
- `bin/factory-claude` and `bin/factory-codex` are the `binaryPath` of the factory's provider
  instances. Each instance has a dedicated home (`~/.claude-factory`, `~/.codex-factory`) with its
  own login, so workers never see Philip's sessions, plugins, hooks or MCP servers.
- Profiles reference only factory instances. Gates use the same sandbox without a runtime home.

## Evidence
Shell probe and T3 run probe-2 on the spike server: `~/.azure` invisible, ssh-agent unavailable,
docker and sudo refused, commits made as `software-factory` unsigned (`.audit/decisions.tsv`).

## Consequences
- Philip performs two one-time logins (`CLAUDE_CONFIG_DIR=~/.claude-factory claude auth login`,
  `CODEX_HOME=~/.codex-factory codex login`). Agents never copy credentials.
- Repos that need docker for tests must opt in per repo (`--allow-docker`), which is root-equivalent.
  Off by default.
- All factory repos' T3 worktrees are visible to each worker. Hidden acceptance checks therefore never
  live in a worktree after authoring (ADR-0004).
- Network stays open (agents need their APIs). Exfiltration of repo content is possible; credential
  theft from HOME is not.
