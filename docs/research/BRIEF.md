# Research brief (shared by all discovery agents)

## Goal

Philip wants a self-hosted Agentic Software Factory: a system that takes intent, specs and
acceptance criteria and produces verified pull requests with minimal human operation.
Phases: discovery, architecture, harness, capabilities, workflows, human interaction,
verification, observability/evals, then a minimal vertical slice
(intent, plan, implement, independent review, remediation, verification, PR).

## Environment facts already established (2026-11-29)

- Host `hecloud-work`: Incus container "Work" on a Linux VPS. Ubuntu 26.04, 12 cores, 20 GiB RAM.
  A separate "Personal" container exists. We are in Work and must never touch Personal.
- T3 Code v0.1.13 runs as user systemd service `t3code.service` (`t3 serve`). Data in `~/.t3`.
  Binary is compiled; web client bundle in `~/.t3/runtime/versions/0.1.13/client/assets`.
- T3 has a durable workflow engine (`t3 workflow start|list|show|resume|cancel|signal|withdraw|questions|hooks|store`),
  currently disabled (`"workflowsEnabled": true` in `~/.t3/userdata/settings.json` turns it on).
  Client has `WorkflowDefinitionEditor-*.js` and `_chat.workflows-*.js`.
- T3 also exposes MCP tools to agents (`delegate_task`, `orchestrator_capabilities`, `schedule_task`,
  `t3_thread_*`, `t3_worktree_*`, `t3_workflow_stop`, `watch_pull_request`, `link_pull_request`, ...).
- Runtimes: Claude Code 2.1.332, Codex CLI 0.172.0 (`codex app-server` is running), OpenCode also configured in T3.
- Tooling: node 24, bun 1.4, pnpm 12, gh 2.103, docker 29, python 3.14, uv, Postgres 18 (system), tailscale, cloudflared.
- Existing harness: `~/.claude/skills/full-stop/SKILL.md` (plan, Fable plan review, implement,
  Codex PR review up to 3 rounds, merge) and the pstack plugin (`~/.claude/plugins/cache/pstack-claude/pstack/0.9.102`).

## Hard constraints

- Portability: Work has Claude Code and Codex. Personal has only Claude Code. The same factory must
  run in both with only environment config changing. Workflows are separate from runtime/model choice.
  Per-environment capability discovery and mapping. Single-provider envs get independent review
  via separate sessions; multi-provider envs prefer cross-provider review. No automatic
  cross-environment fallback. Neither Codex nor Claude may be a mandatory dependency of the core.
- T3 Code stays the primary interactive interface. Do not assume a T3 integration mechanism exists. Verify it.
- Reuse before build. Prefer native capabilities, then established OSS, then small components.
- No secrets in output. Never print token, key or credential values. Names and paths are fine.
- Read-only discovery. Do not change configuration, start services, or write outside
  `~/repos/software-factory/docs/research/` and your scratchpad.
- Verify claims against source code or by running commands. Label each claim: verified (how), documented (source URL), or inferred.

## Output

Write your findings to the file named in your task, under `~/repos/software-factory/docs/research/`.
Lead with a 10-line summary of the findings that matter most for the architecture. Then details with
evidence. End with "Open questions" and "Implications for the factory". Keep it under ~600 lines.
Your final message: the summary plus the file path.
