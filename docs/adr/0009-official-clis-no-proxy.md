# ADR-0009: Official runtimes under Philip's own login; no CLIProxyAPI

Status: accepted. Date: 2026-11-29.

## Context
CLIProxyAPI pools subscription OAuth tokens behind a proxy. Anthropic's terms forbid intermediating
Claude.ai credentials, and OpenAI's Services Agreement restricts credential sharing
(`docs/research/runtimes.md` item 10).

## Decision
Agents run through T3's own provider integrations, which drive the unmodified Claude Code and Codex
binaries under Philip's login. No credential proxy. If volume grows or other people trigger runs,
move to API keys through new provider instances (ADR-0002).

## Consequences
Subscription rate limits are the real capacity limit (Claude's 7-day window was at 90 % on
2026-11-29). Concurrency caps and bindings must respect them.
