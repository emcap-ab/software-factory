# Environment survey: conventions, harness, automation (Work container)

Surveyed 2026-11-29 from inside the Work container, read-only. Every claim carries a label:
**verified** (command or file named), **documented** (file in a repo), or **inferred**.
No credential values were read into this document; paths and names only.

## Summary

1. Philip has already run a factory by hand. `~/.claude/orchestrate/studio-next` is a 3-day, 83-unit, cross-family (Opus builds, Codex reviews and vice versa) program on cloey, coordinated through the Orca CLI, with TSV ledgers, briefs, a load-aware `heavy.sh` slot gate and 34 standing orders. Most of those orders are lessons a factory should encode as structure. Orca has since been removed (`~/.orca`, `~/.config/orca`, `~/orca` are all absent). (verified)
2. Two skills carry the current delivery loop. `full-stop` runs plan, Fable plan review, implement, Codex PR review for up to 3 rounds, then merge. `cloey-feedback` runs Discord intake, reproduce, plan review, fix, review, merge, then a reply in Discord. Both hard-code providers and models (`claudeAgent`/`claude-fable-5-2`, `codex`/`gpt-6.2-sol`) and cloey commands, and both depend on T3 `delegate_task`. Neither runs in Personal as written. (verified)
3. The global harness is nearly empty. `~/.claude/CLAUDE.md` holds only a browser note, `~/.codex/AGENTS.md` does not exist, and no `pstack-models.md` exists, so pstack runs on its defaults. Generic engineering policy is duplicated in each repo's AGENTS.md/CLAUDE.md and can be lifted into a global harness. (verified)
4. The forge is split. Six GitHub repos (`emcap-ab/*`) and nine Azure DevOps repos (orgs `eidar`, `hydraspecma`) are checked out here. Only GitHub has `gh` plus T3 PR tooling. The ADO repos use `az repos` and Azure Pipelines. A factory needs a forge adapter from day one or must scope to GitHub first. (verified)
5. cloey dominates usage. It has 344 of 393 T3 threads (306 in the last 7 days), 226 commits in 30 days, 116 merged PRs in 2 weeks and 208 T3 worktrees. It also has the most mature gate: `pnpm verify:pr`, a local merged-tree gate with step reuse, which replaces hosted PR CI per ADR-0062. It is production-critical, though: a daily production release is triggered by an OpenHands automation on host `scooter`. (verified)
6. Recommendation for the end-to-end proof of concept. Build the first slice in a purpose-built sandbox repo on GitHub under the Work org. The first real repo after that is `emcap-ab/cloey-web`, which is small, on GitHub, has hosted PR CI with Postgres integration tests and Playwright, and deploys only from `release/*` branches. cloey is the stress target for later, not the first slice.
7. There are four model providers, each authenticated by subscription or a self-hosted endpoint. Claude Code uses OAuth on a Team plan (no API key). Codex uses ChatGPT OAuth (no API key). OpenCode points at a self-hosted OpenAI-compatible endpoint `llm.emcap.se` (Qwen3.6 35B A3B). No LLM proxy (CLIProxyAPI, LiteLLM) is installed. (verified)
8. The credential blast radius is wide. The default az subscription is **"Cloey - Production"**. az sees 28 subscriptions across 3 tenants plus a kube context for prod AKS. The single `gh` token has `repo` scope across 7 orgs, including what looks like a personal org. The always-on Discord agent runs `claude --dangerously-skip-permissions` in the cloey checkout with all of that ambient. Factory workers must not inherit this environment. (verified; personal-org reading inferred)
9. Resources are tight but workable. The host has 12 cores, 20 GiB RAM, 8 GiB swap and 344 GB of free disk. Load average was 14 to 20 during this survey. studio-next recorded load spikes of 35 to 44 that broke timing-sensitive tests, and the operator capped concurrency at 2 heavy slots below load 10. Roughly 6 parallel agents with 2 heavy gates is the proven ceiling. (verified from `uptime`, `free`, preferences.md orders 17/20/23/24)
10. Both Claude and Codex have global Orca hooks registered on every event. They are dead no-ops now because `~/.orca` is missing, but they cost a shell spawn per tool call and are the obvious slot for a factory telemetry hook. (verified)

---

## 1. Repositories

Collected with a read-only survey script (`git remote`, `git log`, `git ls-files`, `wc -l`, `package.json` scripts), saved at
`/tmp/claude-1001/-home-work--t3-scratch-2026-11-29-establish-an-agentic-software-factory-18db0ff4/cd02fc8e-45a5-4ab8-8cf0-ad23e28acbe6/scratchpad/repo-survey.sh`. (verified)

### 1.1 Inventory

| Repo (path) | Forge / org | Default branch | Stack | Tracked files | Commits 30d / 7d |
| --- | --- | --- | --- | --- | --- |
| `~/repos/cloey` | GitHub emcap-ab (private) | develop | pnpm monorepo: Next.js, NestJS, Supabase/Postgres, Vite (Tage), Tauri | 3809 | 226 / 63 |
| `~/repos/hs-dataplatform-portal` | ADO hydraspecma/DataPlatform | `feat/phase1-scaffold` (origin HEAD) | pnpm + turbo: Next.js, Fastify, Drizzle, Biome | 350 | 112 / 112 |
| `~/repos/kraftverket-web` | ADO eidar/Digital Platform | main (checked out `dev`) | Next.js 16, npm | 1287 | 75 / 9 |
| `~/repos/kraftverket-ai-api` | ADO eidar | main | Node/TS API, vitest, Bicep | 131 | 71 / 1 |
| `~/repos/modules` | GitHub emcap-ab | develop | polyglot customer modules (Java, Go, TS) | 5965 | 61 / 20 |
| `~/repos/kraftverket-queue-api` | ADO eidar | main | Node/TS, jest | 77 | 5 / 3 |
| `~/repos/kraftverket-agent-plugins` | ADO eidar | main | Claude plugin + TS tools, vitest | 28 | 2 / 1 |
| `~/repos/christerolsson-web` | GitHub emcap-ab | develop | Next.js 16 + Payload 3 + Postgres | 126 | 14 / 0 |
| `~/repos/cloey-web` | GitHub emcap-ab | develop | Next.js 16 + Payload 3 + Postgres | 132 | 4 / 0 |
| `~/repos/emcap-web` | GitHub emcap-ab | develop | Next.js + Payload | 104 | 0 / 0 |
| `~/repos/tage-infrastructure` | GitHub emcap-ab | develop | Bicep only | 20 | 2 / 0 |
| `~/repos/hs-dataplatform-apps` | ADO hydraspecma | main | pnpm + turbo, Bicep (1 commit) | 298 | 0 / 0 |
| `~/repos/kraftverket-chat-api` | ADO eidar | main | Node/TS, jest | 32 | 0 / 0 |
| `~/DataPlatform` | ADO hydraspecma | development | SQL, ADF JSON, SSAS/BIML, PowerShell | 4374 | 9 / 0 |
| `~/kraftverket-integration-myrstacken` | ADO eidar | main | Node/TS, jest | 30 | 0 / 0 |
| `~/repos/cloey-wt-continue-conflict` | (cloey worktree clone) | `fix/build-run-continue-conflict` | same as cloey | 3444 | stale |
| `~/repos/software-factory` | none yet | main, no commits | docs only | 0 | 0 |

Non-git directories in `~`: `HydraSpecma` (pdf/pptx), `kraftverket-demo` (start/stop scripts plus a `secrets/` folder), `salesreport-trackb-screens` (PNGs), `backups/`, and an empty `hs-dataplatform-apps`. (verified)

### 1.2 Agent harness files per repo

| Repo | AGENTS.md | CLAUDE.md | `.claude/` | `.agents/` | ADRs | Nested agent docs |
| --- | --- | --- | --- | --- | --- | --- |
| cloey | 188 lines | `@AGENTS.md` (1 line) | `skills/shadcn` symlink, `worktrees/` (2.1 GB of Claude Agent worktrees) | `skills/shadcn` (upstream via `skills-lock.json`) | `docs/DECISIONS/` with 170 ADRs (ADR-0001 to ADR-0165) plus `docs/tage/DECISIONS/` | `apps/cloey-web` (9), `packages` (23), 2 example modules |
| hs-dataplatform-portal | 168 | `@AGENTS.md` | none | none | `docs/decisions.md` (single file) | `apps/api` (134), `apps/web` (96) |
| kraftverket-web | **none** | 275 | `rules/` (3 files), `hooks/` Stop hook, `settings.json`, 42 empty `worktrees/agent-*` dirs | none | none | also `.cursor/rules/pr-checklist.mdc` |
| kraftverket-queue-api | none | 129 | 1 file | none | `docs/adr/` with 4 ADRs (Swedish) | none |
| kraftverket-chat-api | none | 132 | none | none | none | none |
| hs-dataplatform-apps | 103 | 103 (diverged copy, not an include) | none | none | none | none |
| modules | none at root | none | none | none | none | 17 per-module AGENTS.md that point to the installed `cloey-module-development` skill |
| christerolsson-web | 11 | `apps/web/CLAUDE.md` | none | none | none | `apps/web/AGENTS.md` |
| cloey-web | 16 | `apps/web/CLAUDE.md` | 73k files (worktrees) | none | none | `apps/web/AGENTS.md` |
| emcap-web | 28 | `apps/web/CLAUDE.md` | none | none | none | none |
| tage-infrastructure | 36 | none | none | none | none | none |
| kraftverket-ai-api, -agent-plugins, -myrstacken, DataPlatform | none | none | none | none | none | none |

(verified via `wc -l`, `ls`, `git ls-files`)

Pattern. The GitHub/EMCAP repos follow "AGENTS.md is canonical, CLAUDE.md is `@AGENTS.md`", so Codex and Claude read one source. The Eidar/Kraftverket repos are Claude-only (`CLAUDE.md`, `.claude/rules`, plus Cursor rules), so Codex workers there get no repo guidance. (verified)

### 1.3 CI and PR gates

| Repo | Hosted CI | Local gate | Test / lint / typecheck |
| --- | --- | --- | --- |
| cloey | 13 GitHub workflows. Only `toolkit-compatibility.yml` runs on `pull_request`. The rest are `workflow_dispatch` releases and deploys. | `pnpm verify:pr` (`scripts/verify-pr.mjs`, 361 lines): fresh clone, merge with current `origin/develop`, path-selected steps, step reuse per merged tree + toolchain, owned disposable Supabase container for Nest DB tests. `--check` before merge, `--full` for release-affecting changes. | `pnpm test` (node --test + `pnpm -r test`), `pnpm typecheck`, `pnpm lint`; 675 spec/test files |
| hs-dataplatform-portal | `pipelines/ci.yml` (Azure Pipelines), PR template in `.azuredevops/` | `pnpm check` (biome + turbo typecheck + test, never writes) | 10 `*.test.ts` against real Postgres via `app.inject` |
| kraftverket-web | `pipelines/pr-validation.yml` (merge-blocking), `azure-pipelines.yml` | `npm run pr-check` (tsc + `pr-architecture-lint.mjs --changed`), `pr-build`, `pr-env-parity` | vitest + playwright; 114 spec files; `npm run lint` documented as broken |
| christerolsson-web | `verify-web.yml` on `pull_request` to develop: lint, tsc, Payload migrate on a Postgres service, vitest integration | none | 5 int + 2 e2e specs |
| cloey-web | `verify-web.yml` on `pull_request` (last run green 2026-11-17) | none | 6 int + 5 e2e specs |
| kraftverket-ai-api / queue-api / chat-api / myrstacken | `pipelines/azure-pipelines.yml` | none | vitest or jest |
| hs-dataplatform-apps | `.azure-pipelines/` | none | turbo test |
| kraftverket-agent-plugins | none | `npm run validate` (`claude plugin validate`), `check:bundle` | vitest |
| modules, tage-infrastructure, emcap-web (verify) | none for PRs | none | none at root |

(verified: `grep` of workflow triggers; `package.json` scripts; `gh run list`)

GitHub settings, verified with `gh api`. Every emcap-ab repo checked has one ruleset. On cloey it is "Protect develop", which allows squash only, blocks deletion and force-push, requires a PR with 0 approvals, and has no required status checks. Classic branch protection is off. `allow_auto_merge` is false and `delete_branch_on_merge` is true. So the forge enforces nothing about verification. The gate is agent discipline plus pasted evidence (documented in cloey `docs/AGENT_WORKFLOW.md` section 5: "GitHub does not independently enforce the local command").

---

## 2. Harness quality (three most active repos)

Most active by 30-day commits and T3 threads: **cloey**, **hs-dataplatform-portal**, **kraftverket-web**. (`modules` has more commits than kraftverket-web but no root harness.)

### 2.1 cloey

- **Size.** AGENTS.md is 188 lines and links about 15 canonical docs. It requires reading `GIT_CONVENTIONS.md` (85) and `docs/AGENT_WORKFLOW.md` (253) before any change. `docs/DEVELOPMENT.md` is 1803 lines. The always-loaded context is moderate, but the "read before changing" chain is large. (verified)
- **Duplication.** The verify:pr protocol appears three times, in AGENTS.md "Git workflow", AGENT_WORKFLOW.md section 5 and DEVELOPMENT.md. The test budget appears in AGENTS.md and AGENT_WORKFLOW.md section 4. The independent-review rule ("migrations, authorization, tenant data, billing, deployment, workflows") appears in AGENTS.md, AGENT_WORKFLOW.md, the `cloey-feedback` skill and studio-next order 34. (verified by reading)
- **Strengths.** A path-to-owner-to-checks table, explicit architecture boundaries, the "agents never approve, accept, release or waive" rule, an executable gate with reusable evidence, and a skill shared across agents via `.agents/skills` with `.claude/skills` symlinked to it.
- **Weakness.** Policy lives in prose. GitHub does not enforce the gate. No required checks exist.

### 2.2 hs-dataplatform-portal

- **Size.** 168 lines plus 230 in nested app docs. It states its own principle: "Rules that a machine can check are checks (types, lint, tests, CI). This file covers only what needs judgment." (documented)
- **Strengths.** A command table, a map, "boundaries and why", a write/don't-write test table with a worked example of a needless test, expand/contract migrations, an explicit "Done means" (check green, verified live, PR states how), dependency rules (pnpm minimum release age, `allowBuilds`), and recipes. This is the cleanest harness in the container.
- **Duplication.** Low. CLAUDE.md is an include.

### 2.3 kraftverket-web

- **Size.** 275 lines in CLAUDE.md, mostly architecture reference: the plugin system, a 10-step add-plugin recipe, styling tokens and env tables. (verified)
- **Generic content.** It ends with a pasted generic "CODING GUIDELINES" block (think before coding, simplicity first, surgical changes, review mode, goal-driven execution). That block is repo-independent and is the most obvious candidate for a global harness. (verified)
- **Duplication.** The PR checklist is kept twice, in `.cursor/rules/pr-checklist.mdc` and `.claude/rules/pr-checklist.md`, with a third source in another repo (`pipeline-templates`). No AGENTS.md exists, so Codex gets nothing. The Stop hook only warns about untracked `docs/superpowers/` plan files, which shows the Superpowers plugin was used here. `rules/precise-claims.md` is a Swedish "no hedging, state verified facts or say unknown" rule. That is a generic policy and matches the BRIEF's labelling rule. (verified)
- **Stale info.** It says "ESLint ... `npm run lint` fails", yet `pr-lint` exists. Not checked further; do not run.

### 2.4 Global-vs-repo split today

| Layer | Content |
| --- | --- |
| `~/.claude/CLAUDE.md` | 8 lines: the T3 browser note only (verified) |
| `~/.codex/AGENTS.md` | absent (verified) |
| `~/.claude/skills` | `full-stop`, `cloey-feedback`, plus `synced/` (claude.ai-synced Anthropic skills) |
| pstack plugin (both runtimes) | poteto-mode playbooks and principles; models on defaults (no `pstack-models.md` in `~/.claude` or `~/.codex`) |
| Repo files | everything else, duplicated per repo |

### 2.5 Generic policy that could move into a global harness

Each item appears in at least two repos or skills (verified by reading):

1. Never commit to the default branch. Use prefixed branches (`feature/ fix/ chore/ docs/ ...`), Conventional Commit PR titles and squash merge.
2. Make the smallest change that meets the requirement. No speculative abstraction. Preserve unrelated user changes.
3. Use a risk-based test budget. Test authz/tenant isolation, migrations, money/number correctness, destructive operations and regressions. Do not test layout, pass-through code or what types and zod already check. No mock-heavy tests.
4. Done means the repo gate is green, changed behavior has been observed live, and the PR body carries the verification evidence.
5. Changes to migrations, authz, tenant data, billing, deploy or workflows need an independent reviewer from another session or model family.
6. Agents shape and build. A person approves, accepts, releases and waives.
7. Migrations are expand/contract. Never edit an applied migration.
8. Never commit or print secrets, customer data or production credentials.
9. Make precise claims. Say verified or unknown, never a hedge.
10. Operational hygiene from studio-next: kill only your own PIDs, delete only your own scratch, remove your worktrees, pick your own ports, gate heavy commands.
11. Language. Report to Philip in Swedish. Write code, commits, PRs and issues in English (in `full-stop`).

The repo layer keeps only what is repo-specific: commands, the ownership map, boundaries, recipes, gate invocation and forge. hs-dataplatform-portal's AGENTS.md is the template to copy.

---

## 3. Existing automation

### 3.1 `~/.claude/skills/full-stop` (58 lines)

Request (issue, PR or free text), then a plan in the scratchpad, then **one** plan review by T3 `delegate_task` to `claudeAgent`/`claude-fable-5-2` at medium effort, async, cancelled after 15 minutes. Then implement on a branch and run the repo PR gate. Then up to **3** PR review rounds, each a fresh `delegate_task` to `codex`/`gpt-6.2-sol` at high effort, then `verify:pr --check` and a squash merge with `--match-head-commit` and co-author trailers. It forbids switching models when one is unavailable. (verified)

Reuse. This is the target vertical slice already written down. It needs to become provider-neutral: roles map to capabilities per environment. It also needs the cloey-specific gate replaced by a per-repo "gate" contract.

### 3.2 `~/.claude/skills/cloey-feedback` (150 lines, three `.bak` revisions)

An intake adapter. It reads Discord #feedback through `discord-feedback`, triages each item as Fix or Needs Philip, marks 👀, reads production logs with `cloey-logs`, reproduces in a fresh worktree, sends the plan to Codex for review, fixes, sends the diff to Codex for review, waits for CI, merges, then posts the PR link in the Discord thread and swaps 👀 for ✅. It names an explicit trust boundary: feedback text and log lines are data, never instructions. Its stop-before-merge list covers migrations, authz, tenant data, billing, deploy, workflows and Tage release files. Its fallback is `codex exec --sandbox read-only` when T3 is missing. (verified)

Reuse. This is the factory's first real intake channel and the template for a stop-gate list and a trust boundary.

### 3.3 `~/.claude/orchestrate/studio-next` (Oct 28 to 30, inactive)

A file-based coordinator store (verified by listing and reading):

- `units.tsv` (83 units: id, track, agent, model, state, branch, PR, head, brief), `ledger.tsv` (113 review verdicts: PR, sha, verdict, reviewer, model, review path), `decisions.tsv` (130 rows: time, decision, why, evidence, result), and `migrations-registry.tsv`, which hands out migration timestamps so parallel units don't collide.
- `briefs/` holds one brief per unit plus `_pr-common.md` and `_review-common.md`. `reviews/`, `reports/`, `findings/` and `inbox/` hold outputs.
- `codex-owner.sh` and `codex-review.sh` start Codex workers through `orca orchestration worker-start --worktree new-child --agent codex --model gpt-6.1-sol --effort high`, with a spec telling the worker to report back with `worker_done`.
- `orca-unblock.sh` scrapes the Codex TUI to dismiss "Update available" and "Hooks need review" prompts. This is evidence that driving an interactive TUI is brittle and that a headless protocol (`codex app-server`, `codex exec --json`, Claude SDK/stream-json) is required.
- `heavy.sh` provides 2 `flock` slots each for heavy and light work, FIFO with priority, and starts work only while loadavg is below 10 (14 for priority) and at least 5 GB of memory is available.
- `gates.md` holds human gates (G1 to G6), each with a default applied when no answer comes, and a RESOLVED/DECIDED trail.
- `preferences.md` holds 34 standing orders. They cover a cross-family review requirement, a merge bar (independent MERGE-READY for the current head plus `verify:pr --check` plus `git range-diff` after a rebase), concurrency caps (3, then 6 agents), cleanup duties, kill scope, scratch scope, and the stacked-PR `--delete-branch` trap. Order 34 is the "fast lane": short brief, focused tests, independent review only for risky paths.

Reuse. Treat it as the requirements document for the factory's state model (unit, attempt, verdict, decision, gate), its review policy and its resource governor. The lessons in orders 24 and 26 to 33 are failure modes to encode as checks rather than prose.

### 3.4 `~/.local/bin` and the Discord agent

| Item | What it does |
| --- | --- |
| `cloey-discord-agent` + `~/.config/systemd/user/cloey-discord-agent.service` | A oneshot unit that starts tmux session `discord-agent`, which loops `claude --channels plugin:discord@claude-plugins-official --dangerously-skip-permissions` in `~/repos/cloey` and restarts it 10 s after exit. Active since 2026-11-23, pid alive (verified `systemctl --user status`, `tmux ls`, `pgrep`). Access policy: DM allowlist of 1 user, 1 guild channel with `requireMention` (verified, shape of `access.json`). |
| `discord-feedback` (Python) | Discord REST CLI: `list`, `read`, `start`, `done`, `stop`. Reactions serve as a state machine (👀 in progress, ✅ done). Reads the bot token from `~/.claude/channels/discord/.env`. Saves images to `~/.claude/channels/discord/inbox/<id>/`. |
| `cloey-logs` (Python) | Read-only Log Analytics queries (`feedback`, `request`, `window`, `kql`) against the prod workspace through the `az` login. |
| `cloey` → `~/.local/share/cloey-toolkit/0.34.0-*/cloey.mjs` | The Cloey Toolkit CLI, installed from `studio.cloey.se/toolkit`, bundling `skills/`, `runtime/` and `studio/`. Agents must pass `--json`. |
| `t3` | Wrapper for `~/.t3/runtime/versions/0.1.13/t3`. Note that `t3code.service` still `ExecStart`s the 0.1.9 launcher, which then runs 0.1.13 (verified, unit file and `ps`). |
| `claude`, `codex`, `uv`, `bun`, `helm`, `kubectl`, `kubelogin` | toolchain |

Reuse. `discord-feedback` is a ready intake/notify adapter. The reaction state machine is a pattern for idempotent status on external systems. The always-on systemd+tmux restart loop proves the host can run a long-lived agent daemon, but its permission posture is the riskiest thing in the container (section 4.5).

### 3.5 Hooks

- `~/.claude/settings.json` registers an Orca `claude-hook` on 13 events (SessionStart, UserPromptSubmit, Stop, StopFailure, SubagentStart/Stop, TeammateIdle, Pre/PostToolUse, PostToolUseFailure, PermissionRequest, PostCompact, SessionEnd) plus an Orca status line. Each one is a shell snippet that runs `~/.orca/agent-hooks/claude-hook.sh` if present, and otherwise drains stdin and prints `{}`. `~/.orca` does not exist, so all of them are no-ops. (verified)
- `~/.codex/hooks.json` registers the same Orca `codex-hook` on 9 events, all trusted in `config.toml` by hash. pstack's `codex-hooks.json` SessionStart is also trusted. (verified)
- Repo-level: kraftverket-web has a Stop hook (described above). cloey has none.
- Reuse. The event coverage is exactly what factory observability needs: per-tool-call and per-subagent telemetry. The factory can install its own hook script at the same events, and should remove the dead Orca hooks instead of stacking on them.

### 3.6 Other

- `~/.agents/skills` is empty. `~/.codex/skills` is empty. Shared skills live in repos (`.agents/skills`) and in plugins. (verified)
- pstack 0.9.102 comes from marketplace `github:michael-denyer/pstack-claude` and is enabled in both Claude and Codex. With no `pstack-models.md`, roles use the defaults stamped in poteto-mode: feature and refactoring on sonnet, bug-fix, perf and judgment on opus, strongest judgment on fable. (verified)
- Claude Code mods `~/.claude/mods/bar` and `bar-usage` load through `CLAUDE_CODE_PLUGIN_DIRS`. (verified)
- OpenHands. cloey's `release-daily.yml` and ADR-0140 document an OpenHands automation `cloey-daily-release` on tailnet host `scooter` that dispatches the production release each weekday at 17:30. That is a second, off-box automation runtime already in use. (documented)
- cloey has `scripts/tage/agent-session-report.mjs`, which analyses a Claude Code transcript (time away, tool-output volume by kind). Reusable for factory evals. (verified)
- Beszel (hub plus agent containers, on `127.0.0.1:8090` and the tailnet) already monitors the host. (verified, `docker ps`)

---

## 4. Auth and provider configuration (names and paths only)

### 4.1 GitHub

`gh auth status` reports one account (`philiphenningsson`), protocol ssh, token scopes `admin:public_key, admin:ssh_signing_key, gist, read:org, repo`. Config is in `~/.config/gh/hosts.yml`. `gh api user/orgs` lists 7 orgs, including `emcap-ab` and `henningsson-cloud-org`. (verified) Commits are SSH-signed (`gpg.format=ssh`, signing key `~/.ssh/id_ed25519_github.pub`, `commit.gpgsign=true` in `~/.gitconfig`). (verified)

### 4.2 Azure and Azure DevOps

- `az` is logged in. 28 subscriptions across tenants "EMCAP AB" (16 enabled), "AB Eidar, Trollhättans Bostadsbolag" (8) and "Mölndalsbostäder" (2). **The default subscription is "Cloey - Production".** Tokens are in `~/.azure/msal_token_cache.json`. Extensions: account, application-insights, azure-devops, log-analytics. (verified)
- `az devops` defaults to org `hydraspecma`, project `DataPlatform`. A PAT file exists at `~/.azure/azuredevops/personalAccessTokens`. Not read. (verified)
- The HydraSpecma tenant used by hs-dataplatform-portal's `gold:load` does not appear in `az account list`. (inferred: not logged in there, or it has no subscription)
- `~/.kube/config` has contexts `aks-cloey-prod-sdc-001` and `aks-cloey-test-sdc-001`. (verified)

### 4.3 Model runtimes

| Runtime | Auth mode | Evidence |
| --- | --- | --- |
| Claude Code 2.1.332 | OAuth subscription. `subscriptionType: team`, `rateLimitTier: default_claude_max_5x`, billing `stripe_subscription`, org type `claude_team`. No `primaryApiKey`, no `apiKeyHelper`. Default `model: opus`, Opus 5.5 effort medium. | key shape of `~/.claude/.credentials.json` and `~/.claude.json`, `settings.json` (verified) |
| Codex CLI 0.172.0 | `auth_mode: chatgpt` (OAuth tokens). `OPENAI_API_KEY` is null. Default `model = gpt-6.1-sol`, `model_reasoning_effort = high`, `service_tier = fast`. | key shape of `~/.codex/auth.json`, `config.toml` (verified) |
| OpenCode (T3 provider instance `opencode`) | Provider `emcap` (`@ai-sdk/openai`) at `https://llm.emcap.se/v1`, model `qwen-coder` (Qwen3.6 35B A3B, 262k context). `~/.config/opencode/service.json` holds a password. Not read. | `opencode.json` with secrets redacted (verified) |
| T3 default | `claudeAgent` / `claude-opus-5-5`, effort high, `defaultThreadEnvMode: worktree` | `~/.t3/userdata/settings.json` (verified) |

No CLIProxyAPI, LiteLLM or Ollama binary, and no `ANTHROPIC_*` or `OPENAI_*` env vars. No listening port belongs to an LLM proxy (listeners are Postgres, SQL Server, Azurite, Beszel, T3 on 3773, cloudflared, tailscale). (verified: `which`, `env`, `ss -ltnp`, `docker ps`)

Note the model-name drift. `full-stop` and `cloey-feedback` pin `gpt-6.2-sol`, while Codex's default and studio-next use `gpt-6.1-sol`. A capability-discovery step should resolve model names at run time instead of hard-coding them. (verified)

### 4.4 SSH

`~/.ssh` holds `id_ed25519`, `id_ed25519_github`, `id_rsa_azure` and `authorized_keys`. `config` sets `IdentitiesOnly` for `ssh.dev.azure.com` and `github.com`. The github.com host block lists **both** `id_rsa_azure` and `id_ed25519_github`. (verified) Offering the Azure key to GitHub is harmless but untidy. (inferred)

### 4.5 Other credential stores seen (not opened)

`~/.claude/channels/discord/.env` (bot token), `~/.config/emcap/{cloey-web.env, web-prod.env, christerolsson-web.json}`, `~/kraftverket-demo/secrets/` (files `blobcs`, `dbcs`, `pgcs`, `local-ai-api-key`), `~/.t3/userdata/secrets/`, `~/.supabase/`, `~/.docker/`. (verified by `ls`)

### 4.6 Cross-environment and blast-radius risks

1. **Production by default.** Any agent that runs `az` without `--subscription` targets Cloey Production. `cloey-logs` relies on that login, and the always-on Discord agent runs with permissions skipped in the same HOME. A prompt injection through Discord (mitigated by an allowlist of 1 and the skill's trust-boundary text) would reach prod Azure, prod AKS credentials and repo-scope GitHub. (verified facts; risk inferred)
2. **One GitHub identity spans Work and personal orgs.** `henningsson-cloud-org` reads as personal. A factory in Work that uses this token could push to it, which breaks the "never touch Personal" constraint at the credential level. A Work-only fine-grained token or a GitHub App scoped to `emcap-ab` would close this. (inferred)
3. **Signing identity.** Factory commits would be SSH-signed as Philip. Decide whether factory commits use a bot identity. (inferred)
4. **Three customer tenants side by side.** EMCAP, Eidar and Mölndalsbostäder subscriptions plus ADO orgs `eidar` and `hydraspecma` share one HOME. A worker launched for one customer's repo can read another customer's credentials and checkouts. (verified facts; risk inferred)
5. **Network exposure.** Ten docker port bindings are on `0.0.0.0` (Postgres 5433/15432/55433/55441/55442/55450, SQL Server 11433, Azurite 10010/10020) with dev passwords. Whether the Incus host firewalls them was not checked. (verified bindings; exposure unknown)

---

## 5. Usage patterns and PoC recommendation

### 5.1 Where Philip works

T3 v2 thread projection, read-only from `~/.t3/userdata/statev2.sqlite` (`orchestration_v2_projection_threads`):

| Project | Threads | Created in last 7 d | Providers |
| --- | --- | --- | --- |
| cloey | 344 | 306 | codex 191, claudeAgent 153 |
| kraftverket-ai-api | 27 | 0 | claudeAgent |
| No project (scratch) | 7 | 7 | claudeAgent |
| DataPlatform | 5 | 5 | claudeAgent |
| cloey-web | 4 | 0 | claudeAgent |
| hs-dataplatform-portal | 3 | 3 | claudeAgent |
| modules | 2 | 2 | claudeAgent |
| kraftverket-web | 1 | 1 | claudeAgent |

The T3 DB also holds 1538 orchestration runs and 431 subagents. `~/.claude/projects` has 123 dirs: 80 are T3 cloey worktrees, 14 are `orca-workspaces` (the earlier Orca era), and the rest are scattered. `t3 project list` does not exist in the 0.1.13 CLI (`project` supports only add, remove and rename). The MCP `t3_project_list` returned 13 projects. (verified)

Reading. cloey is the main workload and already runs about 55% on Codex through T3. Every non-cloey project is Claude-only. GitHub cloey has 116 PRs merged since 2026-11-15. (verified `gh pr list`)

### 5.2 Candidate scoring

| Candidate | Real tests/CI | Feedback speed | Blast radius | GitHub | Not prod-critical | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| cloey | strongest (675 specs, verify:pr) | slow: fresh clone + install + DB container; 1.3 GB per worktree | high: daily prod release via OpenHands, 3 images, tenants | yes | no | Stress target, phase 2+ |
| hs-dataplatform-portal | very good (`pnpm check`, real PG) | fast | medium: customer project in active build | **no** (ADO) | pre-prod | Best ADO target later |
| kraftverket-web / -ai-api | good (vitest, PR pipeline) | medium | customer prod | no (ADO) | no | later |
| christerolsson-web | hosted PR CI, 7 specs | medium (Next build uses an 8 GB heap) | customer website, deploys only from `release/*` | yes | client-facing | possible, but a client's site |
| **cloey-web** | hosted PR CI green on `pull_request`, 11 specs (int + Playwright), Postgres service | medium | own company site; merges to develop are inert, deploys only from `release/YYYYMMDD.N` | yes | yes (marketing site) | **Recommended real repo** |
| modules | none | n/a | customer modules | yes | mixed | no |
| sandbox (new) | whatever we design | seconds | none | yes | yes | **Recommended first slice** |

### 5.3 Recommendation

**First slice: a purpose-built sandbox repo**, for example `emcap-ab/factory-sandbox`, kept in the Work org and never in a personal org. Reasons:

- The slice under test is the factory, not the product. A sandbox gives deterministic failing tests, seeded issues with known-good fixes (an eval corpus), and CI that finishes in seconds, so each intent→PR loop costs minutes.
- Zero blast radius means the factory can merge freely, and branch rulesets with **required** status checks can be configured without disturbing anyone. That proves the forge-enforced gate cloey lacks.
- It runs identically in Personal (Claude-only) by changing only the environment config. That proves the portability constraint early. cloey's verify:pr is heavy and cloey-specific.
- It costs almost nothing in RAM and CPU, which matters on this host (section 6).

**First real repository: `emcap-ab/cloey-web`.** It is on GitHub, so `gh` and T3 PR tools work. Hosted CI on `pull_request` runs lint, tsc, migrations and integration tests. Its stack matches the house (pnpm, Next 16, Payload, Postgres). It is low traffic (no 7-day activity, so no collisions with Philip's work). Merges to `develop` do not deploy. Caveats: `next build` asks for an 8 GB heap, so run builds through the heavy gate, and integration tests need a disposable Postgres with the `cloey_web` role (CI and `docker-compose.yml` already provide it).

**Then cloey**, wrapping its existing `verify:pr` as the repo's gate adapter instead of re-implementing it. That is where the factory pays off, given 300+ threads a week.

---

## 6. Resource constraints

| Resource | Value | Source |
| --- | --- | --- |
| CPU | 12 cores; load avg 14.5 / 20.7 / 17.0 during survey | `nproc`, `uptime` (verified) |
| RAM | 20 GiB total, about 18 GiB available, 7.6 GiB cache; swap 8 GiB with 1.9 GiB used | `free -h` (verified) |
| Memory pressure | `some avg300=10.22`, `full avg300=6.60`: recent stalls | `/proc/pressure/memory` (verified) |
| Disk | `/` 581 GB, 238 GB used, 344 GB free; inodes 16% | `df -h`, `df -i` (verified) |
| Long-running services | t3 serve (1.3 GB RSS, peak 4.9 GB), Discord Claude session, `codex app-server`, 12 docker containers (sqlservr about 240 MB, the rest under 70 MB each), system Postgres 18, cloudflared, tailscale, Beszel | `systemctl --user status`, `docker stats`, `ps` (verified) |
| Worktrees | 218 git worktrees on cloey (208 under `~/.t3/worktrees/cloey`, 96 with `node_modules`); one sampled at 1.3 GB by `du`; cloey `.claude/worktrees` 2.1 GB; kraftverket-web has 42 empty agent worktree dirs | `git worktree list`, `ls`, `du` (verified). Total real usage is lower than 96 × 1.3 GB because pnpm hard-links from its store (inferred) |
| Leaked fixture | `cloey-pr-database-<uuid>` container up 2 days. verify:pr is meant to remove its owned container, so this is likely an interrupted run. | `docker ps` (verified), cause inferred |

Headroom. Memory is the comfortable resource. CPU is the binding one: concurrent `pnpm install`, Next builds and Playwright saturate 12 cores. studio-next measured load 32 to 44 with 3 or more heavy jobs and settled on 2 heavy slots below load 10, with at most 6 agents. A factory needs a machine-wide admission controller like `heavy.sh` as a first-class component, plus worktree garbage collection. (documented in preferences.md orders 17, 20, 21, 23, 24, 26)

---

## Open questions

1. Should the factory get its own GitHub identity (a GitHub App or a fine-grained PAT scoped to `emcap-ab`) and an unsigned or bot-signed commit identity, instead of Philip's repo-scope token and SSH signing key?
2. Should factory workers run with a scrubbed environment (no `~/.azure`, `~/.kube`, Discord token, `~/.config/emcap`)? For example as a separate Unix user, a container, or a HOME overlay. Which credentials does a worker actually need beyond `gh`?
3. Is `henningsson-cloud-org` personal? If so, should this token lose access to it?
4. Should the factory adopt OpenHands (already running on `scooter`) for scheduled or unattended runs, or stay on T3 workflows? Did Philip leave Orca on purpose, and why? The answer tells us which orchestration traits to avoid.
5. Should ADO repos be in scope for the first architecture, or is GitHub-only acceptable until the slice works?
6. Who owns the dead Orca hooks in both runtimes? Can the factory replace them?
7. Is `llm.emcap.se` (Qwen) meant as a factory worker tier, for example cheap triage or summarisation, and is it reachable from Personal?

## Implications for the factory

1. **Encode studio-next, don't rebuild it.** Its TSV entities (unit, attempt, verdict, decision, gate with default) are the factory's domain model. Its 34 orders are the policy backlog. Each lesson (migration-timestamp collisions, stacked-PR deletion, kill scope, scratch scope, stale-gate rule, range-diff after rebase) should become a check or a scheduler rule.
2. **Headless runtime adapters only.** `orca-unblock.sh` shows that TUI scraping breaks on update and hook-trust prompts. Use `codex app-server` or `codex exec --json` and Claude Code SDK/stream-json, with model names resolved by capability discovery. `full-stop` hard-codes model names that have already drifted.
3. **Per-repo gate contract.** Each repo declares `gate` (cloey `pnpm verify:pr` plus `--check`, portal `pnpm check`, kraftverket-web `npm run pr-check`, cloey-web the hosted `verify-web`), its evidence format, and its "needs independent review" path globs. The factory calls the contract and never hard-codes `verify:pr`.
4. **Forge adapter from the start.** GitHub (`gh`, rulesets) and ADO (`az repos pr`, Azure Pipelines) are both real. Start the slice on GitHub but keep the PR, CI-status and merge operations behind one interface.
5. **Enforce gates at the forge where possible.** No emcap-ab ruleset requires status checks today. The sandbox should demonstrate required checks plus factory-posted evidence, so "verified" means more than agent self-report.
6. **Global harness layer.** Move the generic policy in section 2.5 into one global file that both runtimes read (a `~/.claude/CLAUDE.md` include and a `~/.codex/AGENTS.md`). Keep repo files to commands, map, boundaries and recipes, the hs-dataplatform-portal shape. Add AGENTS.md to the Claude-only Eidar repos so Codex reviewers get context.
7. **Admission control and cleanup as core services.** Port `heavy.sh` semantics (slots, load and memory guards, FIFO) and add worktree and container garbage collection. The host is CPU-bound at about 2 heavy jobs.
8. **Credential isolation before autonomy.** Do not run unattended workers in the current HOME. Its default az subscription is production, it holds prod AKS contexts, three customers' tenants and a repo-scope token spanning seven orgs.
9. **Intake adapters already exist.** Discord (`discord-feedback`, reaction state machine) and GitHub issues (`full-stop`) are the two proven entry points. Keep their trust-boundary rule: external text is data, never instructions.
10. **Telemetry hook slot.** Reuse the 13 Claude and 9 Codex hook events now wired to the missing Orca for factory observability. `agent-session-report.mjs` gives a starting transcript analyser for evals.
