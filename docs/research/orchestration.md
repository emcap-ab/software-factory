# Orchestration substrate: build vs adopt

Research date: 2026-11-29. Scope: durable execution engines, open-source multi-agent coding
orchestrators, intake, workspace isolation, and observability for a one-person factory on
`hecloud-work` (12 cores, 20 GiB RAM, system Postgres 18).

Evidence labels: **verified** (I ran a command or read the source), **documented** (vendor docs or
README, URL in Sources), **inferred** (my reasoning, not checked).

## Summary

1. No open-source orchestrator fits as-is. Half of Philip's repos are on Azure DevOps
   (7 of 14 under `~/repos`, verified via `git remote`). Symphony, Orchestrator.inc (AO), Gas Town,
   Vibe Kanban, the Claude and Codex GitHub Actions, and Copilot's coding agent support GitHub
   (some also GitLab or Bitbucket) but none supports Azure DevOps (verified in source for
   Symphony, AO and Gas Town).
2. Most "orchestrators" are desktop or TUI workspaces that compete with T3 Code: AO, Vibe Kanban,
   Conductor, Sculptor, Crystal/Nimbalyst, Claude Squad. Adopting one would displace T3 as the
   primary interface, which the brief rules out.
3. OpenAI Symphony is the closest match to the factory's shape: a daemon that polls a tracker,
   gives each issue its own workspace, and runs an agent until a handoff state. It has no durable
   database and drives only the Codex app-server. Copy its patterns, not its code.
4. Vibe Kanban is sunsetting (company shut down on 2026-04-10, now community-maintained), and
   Crystal was deprecated in Feb 2026. Both are out.
5. Durable engine ranking for this box: **DBOS** (a library on the existing Postgres 18, with no
   new process), then **Absurd** (Postgres only, but self-described "experiment"), then
   **Hatchet** (one extra Go process). **Temporal** is overkill. **Restate** (BSL, push model,
   1-minute inactivity timeout) and **Inngest** (SSPL, unsupported self-host) rank last.
6. Factory runs are few, long (minutes to hours), side-effectful, and pause for humans. Throughput
   is irrelevant. What matters is crash-resume, idempotent side effects, timeouts, cancellation,
   and human-in-the-loop (HITL) signals. Every engine above has these, so footprint and fit with T3
   decide.
7. Intake: use a tracker adapter with two implementations, GitHub Issues + labels and Azure DevOps
   work items (`az boards`; the `azure-devops` extension is installed, verified). Keep spec and
   acceptance criteria as files in the repo. Reject Linear (a third system) and Beads (needs Dolt
   and is agent memory, not human intake).
8. Isolation: git worktrees plus the agents' own sandboxes by default. `bwrap` works here, and
   Docker works nested (both verified). Use containers only for runs that need services. The
   orchestrator, not the agent, holds forge and tracker credentials.
9. Observability: start with JSONL + SQLite/Postgres. Both CLIs already write transcripts and have
   headless JSON streams (verified). Add an OTel Collector later. Langfuse needs at least 4 cores,
   16 GiB and 100 GiB disk, which this box can't spare. Phoenix (ELv2, SQLite) is an optional
   trace viewer. The OTel GenAI conventions are still "Development".
10. Recommendation: use T3's workflow engine as the substrate if it meets the criteria in the
    Recommendation section. Otherwise use DBOS-TS on system Postgres behind a runtime-agnostic
    factory core. Build the core, a small state machine plus adapters. Adopt the engine.

---

## 1. Durable execution engines

### What the factory needs from an engine

- Runs last 10 to 120 minutes per agent step and pause for days waiting on a human. A durable
  timer or wait must not hold a process or a connection.
- Steps have external side effects: git push, opening a PR, posting a review comment. Each step
  must be idempotent, or keyed so that a replay converges (inferred, see
  principle "make operations idempotent").
- A crash in the middle of an agent session should resume the session, not restart it. Both CLIs
  support this. `claude --resume <session-id>` and `codex exec resume` exist (verified via
  `--help`). The engine only has to checkpoint the session id before the long call (inferred
  design).
- Expected volume is tens of runs per day. Any engine handles that (inferred).

### Comparison

| Engine | Self-host footprint | Durability model | HITL | Timeouts / retries | Cancellation | SDKs | License |
|---|---|---|---|---|---|---|---|
| **DBOS Transact** | Library in your process. Postgres only, "no separate orchestration server" (documented). Zero new processes here because Postgres 18 is running (verified `pg_lsclusters`). | Checkpoints workflow inputs and step outputs in a Postgres "system database". Recovery replays from the first step without a checkpoint. Workflows must be deterministic and steps idempotent (documented). | `DBOS.recv(topic, {timeoutSeconds, suspend:true})` plus `DBOS.send`, including from an external `DBOSClient` or the `dbos.send_message` SQL function. `setEvent/getEvent`, `writeStream/readStream` (documented). | `recv`/`getEvent` timeouts (default 60 s). Workflow timeouts and step retries exist. Queues with per-queue concurrency and rate limits (documented). | `cancelWorkflow` preempts at the next step. A running step is not interrupted but gets an `AbortSignal` (`DBOS.stepStatus?.cancelSignal`). Also `resumeWorkflow`, `forkWorkflow` from step N, `rewindWorkflow` (documented). | TS 1.5k stars, Python 1.7k, Go. Releases weekly (v5.7 on 2026-11-24, verified). | MIT. Conductor (the control plane) is commercial and optional (documented). |
| **Absurd** (Earendil) | Postgres only. One SQL file (`absurd.sql`) of stored functions. Habitat web UI is a separate Go binary (documented). | Steps checkpointed in Postgres. Retries apply to whole tasks and replay checkpoints. Pull-based workers with a lease that each checkpoint write extends (documented). | `ctx.awaitEvent(name)` with a timeout. First emit wins, payloads immutable (documented). | `maxAttempts`, `retryStrategy` (`fixed`, `exponential`, `none`). Spawn-time `maxDuration` and `maxDelay` (documented). | Cancel via code or `absurdctl`. Detected at the next checkpoint or heartbeat (documented). | TS and Python, Go experimental. v0.5.1 (2026-10-20, verified). | Apache-2.0 (verified). README calls it "An experiment in durability" and says much of it was AI-written (documented). |
| **Hatchet** | Go engine plus API in one `hatchet-lite` image, plus Postgres. RabbitMQ is optional and Postgres is the default queue. Lite is "designed for development and low-volume use-cases" (documented). Ports 8888 (UI) and 7077 (gRPC). | Durable tasks with a Postgres event log. | Durable `waitFor` events (inferred from SDK docs, not read in full). | Per-task timeouts and retries (inferred). | Cancel via API and UI (inferred). | TS, Python, Go, Ruby SDKs live in the monorepo `sdks/` (verified). | MIT (verified). |
| **Temporal** | Production has four services (frontend, history, matching, worker) plus Postgres/MySQL/Cassandra, with Elasticsearch optional for visibility. `temporal server start-dev` is one process with SQLite, meant for local development and testing (documented). | Event-sourced history with deterministic replay. Workflow code is sandboxed (TS runs in V8 isolates). Long activities need heartbeats (inferred from prior knowledge). | Signals, Updates, Queries. The most mature HITL model (documented). | Activity start-to-close, schedule-to-close and heartbeat timeouts. Rich retry policies. | Cancellation scopes that propagate into activities via heartbeat (inferred). | TS and Python are both mature (sdk-typescript pushed 2026-11-27, verified). | MIT (verified). |
| **Restate** | Single `restate-server` process with all roles, on RocksDB. Defaults: `rocksdb-total-memory-size` 2.0 GiB (minimum 256 MiB) and invoker memory limit 1.5 GiB (documented). | Journal in its own replicated log (Bifrost). Push model: the server calls your service over HTTP (documented). | Awakeables (`ctx.awakeable()`, resolve over HTTP) and workflow promises (documented). | Retries default to 70 attempts, then pause. **Inactivity timeout is 1 minute and abort timeout 10 minutes**, so a 60-minute `ctx.run` needs both raised (documented, with my inference on `ctx.run`). | Invocation cancel and kill (inferred). | TS SDK has 128 stars. Python exists. | **BSL 1.1** with an Additional Use Grant: no public Restate platform service (verified LICENSE). Fine for private use. |
| **Inngest** (self-hosted) | `inngest start` single binary. By default the queue and state live in in-memory Redis with snapshots, and history in SQLite. Postgres and Redis optional (documented). | Step memoization over HTTP push to your app. | `step.waitForEvent` (inferred). | Step retries, `--queue-workers` 100 (documented). | Cancel on event (inferred). | TS SDK `inngest-js` is GPL-3.0 (verified). | Server is **SSPL** with a delayed Apache 2.0 future license (verified). "Does not guarantee direct support for self-hosted instances" (documented). |
| **Plain Postgres/SQLite queue + state machine** | Zero new processes. Options include `graphile-worker` (MIT, TS, 2.5k stars, pushed 2026-11-25), `pgmq` (5.4k stars), or one table with `SELECT ... FOR UPDATE SKIP LOCKED` (verified repo stats). | Whatever you write: a `work_item` row with an explicit state enum and an append-only `event` table. | A state such as `awaiting_human` that a CLI or webhook moves. | You write leases, backoff, and reapers. | You write it. | n/a | n/a |

### Ranking for a one-person factory on a 20 GiB box

1. **DBOS (TS).** It adds no process, reuses Postgres 18 (one logical database), and is MIT. It has
   the richest management API of the light options (cancel, resume, fork, rewind, list steps), a
   proper suspend-while-waiting HITL primitive, and queues with concurrency caps for "max N agents
   at once". Weakness: the deterministic-workflow rule means agent calls must sit inside steps, and
   a step crash re-runs the step. Mitigate by making "start session" and "await session" separate
   steps keyed by session id (inferred).
2. **Absurd.** It has the smallest conceptual surface, puts its logic in SQL, and offers TS and
   Python. I rank it second because it is 0.x and labelled an experiment. Its lease model also
   requires a checkpoint or heartbeat inside long agent steps.
3. **Hatchet Lite.** It is good if you want a UI and dashboard for free, but it adds one long-lived
   Go service plus a gRPC port and auth to manage.
4. **Plain queue + state machine.** It is viable and is what Symphony effectively does in memory.
   You would rebuild leases, retries, timers and HITL. Choose it only if T3's engine fails and
   DBOS is rejected.
5. **Temporal.** It has the strongest semantics, but the production topology is four services plus
   a database, and the determinism sandbox adds friction. That is too much for one person and tens
   of runs a day.
6. **Restate.** Its single binary is attractive, but BSL, the 2 GiB default memory budgets, the push
   model, and the inactivity timeouts fight hour-long agent steps.
7. **Inngest.** SSPL server, GPL SDK, an in-memory Redis default, and no self-host support.

---

## 2. Open-source orchestrators for Claude Code and Codex

Stars and last push come from the GitHub API on 2026-11-29 (verified). "Both" means it drives
Claude Code **and** Codex CLIs, not only their models.

| Project | Shape | Claude + Codex | Durable state | Isolation | Review loop | Structured output | Alive |
|---|---|---|---|---|---|---|---|
| **OpenAI Symphony** | Headless daemon plus an optional Phoenix LiveView dashboard (Elixir reference implementation, about 13k lines). Spec-first: "implement Symphony according to SPEC.md" (verified). | **Codex only.** The agent runner speaks the Codex app-server protocol (verified SPEC §10). | **None by design.** "Restart recovery is tracker-driven and filesystem-driven (without a durable orchestrator DB)" (verified SPEC §7.4). | Per-issue directory under a workspace root, with path-safety invariants and lifecycle hooks (verified SPEC §9). | Ends at a handoff state such as `Human Review`. Review logic lives in the `WORKFLOW.md` prompt (verified). | Not specified. | 28.2k stars. Last push 2026-09-15 (2.5 months idle). Apache-2.0. "Low-key engineering preview" (verified). |
| **Orchestrator.inc (AO)**, formerly Composio agent-orchestrator | Go daemon plus Electron desktop and mobile apps. Remote hosts need an AO account sign-in and a Cloudflare tunnel (verified docs). | Yes, with about 30 agent adapters (verified `adapters/reviewer`). | SQLite (sqlc, 283 migrations). "Display status is never stored. It is computed at read time from durable facts" (verified `docs/architecture.md`). | Git worktree per session (verified `adapters/workspace/gitworktree`). | Auto-review coordinator. CI failures and comments routed back to the owning worker (verified `internal/autoreview`). | n/a | 15.3k stars, pushed today. Apache-2.0. Remote PostHog telemetry in release builds (verified `docs/telemetry.md`). GitHub and GitLab only. |
| **Gas Town** (Yegge) | tmux-based multi-agent "town" with Mayor, Polecats, Witness, Deacon, Refinery merge queue, and Convoys (verified README). | Claude by default. Codex is a preset without hooks (it gets a startup `gt prime` nudge instead) (verified README). | Beads (Dolt) plus git-worktree "hooks" plus `.events.jsonl` (verified). | Git worktrees. Docker optional. | The Refinery runs verification gates and merges bors-style (documented). | n/a | 18.9k stars, pushed 2026-11-14. MIT. Needs Go, Dolt, `bd`, tmux, ICU. GitHub and Bitbucket only (verified `internal/`). |
| **Beads** (`bd`) | Git-native, Dolt-powered issue graph for agents (verified README). | `bd setup claude` and `bd setup codex` (documented). | Dolt database with hash IDs. | n/a | n/a | JSON output. | 29.2k stars, pushed today. MIT. |
| **Vibe Kanban** | Rust + React local web app with kanban, workspaces and diff review (verified). | Yes, 10+ executors incl. `claude.rs`, `codex.rs` (verified `crates/executors`). | SQLite via sqlx (verified). | Worktree manager crate (verified). | Inline diff comments sent back to the agent. | n/a | 28.9k stars, pushed today, but **sunsetting**: the company shut down 2026-04-10 and the project is community-maintained (documented). |
| **Claude Squad** | Go TUI over tmux with a worktree per instance (documented). | Yes (Claude, Codex, Gemini, Aider). | Local instance file. | Worktrees. | Manual. | n/a | 8.9k stars, pushed 2026-11-13. **AGPL-3.0**. |
| **Conductor** (Melty) | Mac app with "isolated workspaces" (documented). | Claude Code, Codex, Cursor. | n/a | Not stated. | n/a | n/a | Closed source, Mac. Out. |
| **Sculptor** (Imbue) | Desktop app with workspaces and skills (documented). | Claude Code and Pi integrated. Other terminal agents run unmanaged (documented). | n/a | Isolated worktrees (earlier versions used containers). | Manual. | n/a | 288 stars, pushed today. MIT. "Experimental research preview." |
| **Crystal** | Deprecated Feb 2026 and replaced by Nimbalyst (verified README). | n/a | n/a | n/a | n/a | n/a | Dead. |
| **Claude Code agent teams** | Built-in lead plus teammates, a shared task list, and file-based mailboxes in `~/.claude/teams` (documented). | Claude only. | Team config deleted at session end. No resume of in-process teammates (documented). | Same checkout. "Two teammates editing the same file leads to overwrites." | `TaskCompleted` and `TeammateIdle` hooks can gate (documented). | n/a | Experimental, off by default. **Does not spawn teammates in `-p` or Agent SDK mode** (documented), so it is unusable as a headless factory substrate. |
| **ruflo** (formerly claude-flow) | MCP server plus hooks plus "98 agents" installed into the repo (verified README). | Claude primary, Codex via MCP. | Its own memory and daemon. | n/a | n/a | n/a | 82.6k stars, pushed today. MIT. Large surface, heavy repo footprint. Not a substrate (inferred). |
| **OpenHands** | Agent platform with Docker sandbox backends. Its "Agent Canvas" can run Claude Code, Codex and other ACP agents (verified README). | Yes, via ACP. | Its own server. | Docker, VMs. | n/a | n/a | 94.5k stars, pushed today. MIT. A heavy platform that competes with T3 (inferred). |
| **Open SWE / "Robin"** (LangChain) | Deep Agents and LangGraph "software factory" (verified README). | No. Runs its own agent. | LangGraph. Deploying as-is "requires Managed Deep Agents" (documented). | Cloud sandboxes. | PR review, CI babysit. | n/a | 11.3k stars. Not accepting issues or contributions. |
| **SWE-agent / Aider** | Single-agent harnesses, not orchestrators. Aider's last push was 2026-05-22 (verified). | n/a | n/a | n/a | n/a | n/a | Out of scope. |
| **Copilot coding agent / Agent HQ** | GitHub-hosted. Assign an issue to Copilot, Claude, or Codex and get a draft PR (documented). | Yes, hosted. | GitHub. | GitHub Actions runners. | PR comments. | n/a | GitHub-hosted repos only. Each session costs a premium request (documented). |
| **Claude Code Action / Codex Action** | GitHub Actions wrappers (10.1k and 1.3k stars, verified). | One each. | Actions run logs. | Runner. | `@claude` / `@codex` on PRs. | Via CLI flags. | GitHub only. Useful as a review step, not as a substrate. |
| **Codex cloud tasks, Factory droids, Devin** | Hosted, proprietary. | No (one vendor each). | Vendor. | Vendor. | Vendor. | n/a | Violates "no mandatory provider" and self-hosting. |

### Source reads (the three most relevant)

**Symphony** (`openai/symphony` @ be10a1b, verified).
- Its value is the spec. `WORKFLOW.md` lives in the target repo and holds YAML front matter
  (tracker, polling, workspace hooks, agent limits) plus a prompt template. "Teams version the
  agent prompt and runtime settings with their code" (SPEC §1). This matches the factory goal of
  workflows separated from runtime choice.
- The orchestrator is one authority owning an in-memory claim state machine
  (`Unclaimed → Claimed → Running | RetryQueued → Released`) plus a run-attempt lifecycle with
  distinct terminal reasons (`Succeeded`, `Failed`, `TimedOut`, `Stalled`,
  `CanceledByReconciliation`) (SPEC §7). Every tick reconciles before it dispatches. A stall
  timeout kills workers with no agent events. Failure backoff is
  `min(10s·2^(n-1), 5m)` (SPEC §8.4).
- The tracker adapter behaviour has six callbacks: `fetch_issues_by_states`,
  `fetch_issues_by_ids`, `agent_tool_specs`, `execute_agent_tool`, `secret_environment_names`,
  and `validate_config` (verified `tracker.ex`). Adapters exist for Linear, GitHub, GitLab, Jira
  and Asana. An Azure DevOps adapter would be small (inferred).
- Secret boundary: tracker writes go through tools that Symphony executes with its own credential.
  "Host-side tracker secret environment variables SHOULD NOT be inherited by the coding-agent
  child process" (SPEC §3.3).
- Gaps for this factory: Codex-only, no durable store (in-flight retry state is lost on restart),
  no independent-review stage, and no structured verdicts.

**Orchestrator.inc** (`OrchestratorInc/agent-orchestrator` @ a5cc562, verified).
- Architecture pattern worth copying: OBSERVE external facts → UPDATE durable facts → DERIVE
  display status at read time. Status like `ci_failed` or `mergeable` is never stored.
- Codex and ACP chat processes run in detached per-session hosts, so a daemon restart does not
  kill an in-flight turn. That is the same property the factory needs from whatever launches
  agents.
- The auto-review coordinator sweeps every minute and triggers a reviewer harness once a worker is
  idle for 1 minute, with a bounded retry per PR head (verified `autoreview/coordinator.go`).
- Gaps: it is a full desktop product that duplicates T3, has an account-gated remote mode,
  remote telemetry, and no Azure DevOps.

**Gas Town** (`gastownhall/gastown` @ 94cc822, verified).
- Ideas worth noting: the Refinery is a per-rig merge queue with verification gates and bisecting.
  Witness and Deacon form a watchdog hierarchy for stuck agents. `gt seance` queries predecessor
  sessions from `.events.jsonl`.
- Gaps: about 15 bespoke concepts, a tmux runtime, a Dolt dependency, Claude-centric hooks, and no
  Azure DevOps. The operating model (Mayor as the AI coordinator) conflicts with "deterministic
  workflow, model as a step".

**Vibe Kanban** (checked for completeness, verified). It has a clean executor abstraction
(`crates/executors/src/executors/{claude,codex,...}.rs`) and a worktree manager. The project is
sunsetting, so I would not take a dependency on it.

---

## 3. Task and issue intake

| Pattern | Fit for one developer with GitHub and Azure DevOps |
|---|---|
| **GitHub Issues + labels** | Native for the 6 GitHub repos. `gh` 2.103 is installed. A label (for example `factory:ready`) acts as the dispatch gate, the same pattern as Symphony's `required_labels`. T3 already exposes `create_issue`, `link_issue` and `watch_pull_request` MCP tools (brief). |
| **Azure DevOps work items** | Required for the 7 ADO repos. `az` with the `azure-devops` extension is installed (verified). Use tags or a board column as the gate. No OSS orchestrator has this adapter, so it has to be built (verified for Symphony, AO and Gas Town). |
| **Linear** | Adds a third system of record. The Linear connector is not authenticated in this environment. Reject. |
| **Beads** | Agent-facing memory and dependency graph backed by Dolt (needs a `dolt` binary, not installed, verified `which`). It suits within-run task graphs, but the durable engine already provides that. Not a human intake channel. Reject for intake. |
| **Spec files in the repo** | `docs/specs/<id>.md` with intent and acceptance criteria, versioned with the code. GitHub spec-kit has 152.9k stars, which shows adoption of the pattern (verified). Symphony's `WORKFLOW.md` is the same idea for workflow policy. |

Recommendation: the tracker item is the trigger and the human-visible state. The spec file is the
content of record. The factory's own database holds run state. Define one `Tracker` port shaped
like Symphony's (fetch by state, fetch by ids, comment and transition, validate config, secret env
names) with GitHub and ADO adapters. A T3 thread or `t3 workflow start` is a third, manual intake
path (inferred).

---

## 4. Workspace isolation and secret scoping

| Option | Cost | Isolation | Notes for this host |
|---|---|---|---|
| **Git worktree per run** | Milliseconds, shared object store. | Filesystem convention only. | T3 already manages `~/.t3/worktrees` (verified). Agents share `~/.claude` and `~/.codex` auth. Combine with the agent's native sandbox. |
| **Agent native sandbox** | None. | Process-level. Codex uses `--sandbox` modes (verified `--help`). Claude Code uses bubblewrap on Linux (inferred from docs). | `bwrap --ro-bind / / true` succeeds inside this Incus container. `unshare -Ur` fails on `uid_map` (both verified), so bwrap works through its own path. Test each CLI's sandbox before relying on it. |
| **Docker container per run** | Seconds, plus image upkeep. | Namespaces with cgroups and seccomp. | Docker 29 runs nested on overlayfs with AppArmor and seccomp (verified `docker info`). About 10 project containers are already running, so mind RAM. Needed when a run must start Postgres, Azurite, or similar. |
| **Devcontainers** | As Docker, plus spec parsing. | As Docker. | `@devcontainers/cli` is maintained (3k stars, pushed 2026-11-26, verified). Use it only for repos that already ship `.devcontainer/`. |
| **Nested Incus** | Heavy. | VM-like. | Avoid. It risks touching host-level config and the Personal container (inferred). |
| **dagger/container-use** | Container per agent via MCP. | Containers plus git branches. | 4.1k stars, pushed 2026-11-14 (verified). An option if containers become default. |

Secret scoping per run (inferred design, following Symphony §3.3 and §11.5):
- The orchestrator holds forge and tracker tokens (GitHub fine-grained per repo, ADO PAT per
  org). Pushes, PR creation and tracker transitions are orchestrator steps, not agent actions.
  The agent's child env gets an allowlist only.
- Agent model credentials are file-based (`~/.claude`, `~/.codex`). Containers need read-only
  mounts of exactly those files. That limits how far isolation helps against a hostile repo.
- Runtime env per workflow step comes from a named profile, never the orchestrator's full env.

---

## 5. Observability for agent runs

| Source | What it gives | Status |
|---|---|---|
| **Claude Code OTel** | `CLAUDE_CODE_ENABLE_TELEMETRY=1` exports metrics such as `claude_code.token.usage`, `claude_code.cost.usage`, `claude_code.session.count` and `claude_code.pull_request.count`. It also exports log events such as `claude_code.api_request`, `claude_code.tool_result` and `claude_code.tool_decision`. Traces are beta (`CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1`, `OTEL_TRACES_EXPORTER`), with spans `claude_code.interaction`, `claude_code.llm_request` and `claude_code.tool`. Prompt and tool content are redacted unless `OTEL_LOG_USER_PROMPTS` or `OTEL_LOG_TOOL_DETAILS` is set (documented). | Off by default. In `-p` and SDK mode it reads inbound `TRACEPARENT`/`TRACESTATE`, so the orchestrator span can parent Claude's interaction span. Interactive sessions ignore it (documented, agent-sdk/observability). |
| **Codex OTel** | `[otel]` with `exporter`, `trace_exporter` and `metrics_exporter` (`otlp-http`, `otlp-grpc`, `none`), `environment`, `log_user_prompt = false` by default, `span_attributes`, and W3C `tracestate` (documented, plus verified in `codex-rs/otel/README.md`). Events include `codex.conversation_starts`, `codex.api_request`, `codex.tool_decision`, `codex.tool_result` and `codex.user_prompt`. | Off by default. |
| **OTel GenAI semantic conventions** | `gen_ai.operation.name` values include `invoke_agent`, `invoke_workflow`, `create_agent` and `execute_tool`. Attributes include `gen_ai.agent.name` and `gen_ai.conversation.id`. The spec moved to `open-telemetry/semantic-conventions-genai` (verified). | **Development** status (verified). Names can still change. |
| **Headless JSON streams** | `claude -p --output-format stream-json`, `--json-schema <schema>` for structured output, and `--max-budget-usd`. `codex exec --json`, `--output-schema <FILE>`, and `--ephemeral` (verified `--help`). | Available now. |
| **Transcripts on disk** | `~/.claude/projects/*/*.jsonl` and `~/.codex/sessions/YYYY/...` (verified directories exist). | Available now. |
| **Langfuse** (self-hosted) | 7 containers: web, worker, AI gateway, ClickHouse, MinIO, Redis, Postgres. Minimum "4 cores, 16 GiB memory, 100 GiB disk" (documented). | MIT core plus `ee/` (verified). **Too heavy for this box.** |
| **Arize Phoenix** | Web UI with a trace collector. SQLite by default, Postgres 14+ optional (documented). | **Elastic License 2.0** (verified). It accepts traces, not OTLP logs or metrics (inferred), so it would miss Claude's main event channel unless beta tracing is on. |

Recommendation (inferred). Phase 1 uses the factory database for run and step events plus
per-step JSONL artifacts: the agent stream, the structured verdict, and the session id. That
already answers "what happened, what did it cost, where did it fail". Phase 2 runs one
`otelcol-contrib` process with a file exporter, receiving Claude and Codex OTLP and propagating
`TRACEPARENT` from the workflow step. Phoenix can sit behind it on demand. Don't run Langfuse here.

---

## Recommendation: orchestration substrate

**Build the factory core and adopt the durable substrate.** The core is small and specific:
a work-item state machine (intake → plan → plan review → implement → independent review →
remediate → verify → PR → handoff), a `Tracker` port (GitHub, ADO), a `Runtime` port
(Claude Code, Codex, discovered per environment), a `Workspace` port (worktree, container), and
structured verdict schemas. No OSS orchestrator provides this combination with Azure DevOps and
runtime neutrality. The ones closest in spirit either are Codex-only (Symphony) or replace T3
(AO, Vibe Kanban, Gas Town).

**Substrate choice, in order:**

1. **T3 Code's workflow engine**, if it passes the bar below. It is already installed, already
   the primary interface, and already exposes run and question primitives (`t3 workflow
   start|list|show|resume|cancel|signal|withdraw|questions|hooks|store`, verified `--help`). Using
   it makes the human-interaction phase nearly free.
2. **DBOS-TS on system Postgres 18** otherwise. The factory core runs as one Node or Bun service
   (a user systemd unit) that calls T3 through its MCP or HTTP surface for threads and
   notifications.
3. Absurd if DBOS's determinism or recovery model chafes in a prototype.

**What T3's engine must have to win.** The other agent should check each item against source or
a run.

1. **Durability across restarts.** A run survives `systemctl --user restart t3code` and a host
   reboot, resuming at the failed or in-flight step without re-running completed steps. Where is
   the journal stored, and is it SQLite under `~/.t3`?
2. **Long steps.** A step can wait 2+ hours on an agent session without an inactivity kill. It has
   a configurable per-step timeout and a retry policy with backoff and max attempts.
3. **Agent steps for both runtimes.** A step can launch a Claude Code or Codex session (or any T3
   provider) in a specified worktree with a specified model, effort and permission profile, then
   await completion. It must not require Codex or Claude to exist when the workflow doesn't
   reference them (portability to Personal).
4. **Structured results.** A step's output can be captured as JSON and validated against a schema,
   then used for branching (for example a review verdict of `approve | changes_requested`).
5. **HITL.** Questions with timeouts (`questions`, `withdraw` suggest yes) answerable from T3 UI,
   CLI, and ideally phone. A run can block on "approve plan" for days without holding resources.
6. **Cancellation.** Cancelling a run stops the live agent session and cleans up or retains the
   worktree by policy.
7. **Definitions as files.** Workflow definitions are text that can live in a repo, be reviewed,
   and be diffed, not only built in `WorkflowDefinitionEditor`. Ideally per-repo, like Symphony's
   `WORKFLOW.md`.
8. **External triggers and API.** Hooks (present) plus a documented way to start a run from a
   tracker poller or webhook, and to read run state programmatically for the factory core.
9. **Deterministic control flow.** Branching and loops (remediation up to N rounds) expressed in
   the definition, not delegated to a model.
10. **Observability.** A per-step event log exportable to JSONL or OTLP, with the agent session id
    linked to each step.
11. **Concurrency control.** A global and per-repo cap on simultaneous agent runs.
12. **Ownership risk.** Version 0.1.13 has the feature flagged off by default. Confirm license and
    upgrade path, data-migration behaviour across T3 upgrades, and that nothing depends on a T3
    cloud account.

If T3 fails items 1 to 4, use it as the interface only. Put the state machine in DBOS and surface
runs in T3 through threads, `link_pull_request`, and questions mirrored via MCP tools.

---

## Open questions

- Does T3's engine pass the bar above? This is the main fork. The T3 investigation decides it.
- Do Claude Code's and Codex's native sandboxes work inside this Incus container under real load?
  `bwrap` passes a trivial test but `unshare -Ur` fails. Run each CLI's sandbox self-check.
- Can Azure DevOps PR creation and review comments be done with `az repos` alone, or does the
  factory need the REST API? `az` with the `azure-devops` extension is present but untested here.
- Should the orchestrator, not the agent, be the only actor that pushes? That needs a "commit in
  worktree, orchestrator pushes" convention in every workflow.
- How does DBOS 5.x behave with Postgres 18? Compatibility was not checked (inferred fine).
- Is Symphony abandoned (2.5 months without a push) or stable? It matters only for borrowing the
  spec.

## Implications for the factory

- **Don't adopt an orchestrator product.** Treat Symphony's SPEC as the reference design for the
  dispatch loop. Copy its claim state machine, reconcile-before-dispatch, distinct terminal
  reasons, stall timeout, workspace path invariants, repo-owned workflow file, and secret
  stripping. Copy AO's "durable facts, derived status" rule and its idle-triggered auto-review.
- **One `Tracker` port, two adapters (GitHub, ADO) from day one.** ADO is not optional.
- **One `Runtime` port with capability discovery.** Claude (`-p`, `--json-schema`, `--resume`,
  `--max-budget-usd`) and Codex (`exec --json`, `--output-schema`, `resume`, `--sandbox`) both
  support headless structured runs (verified). Personal runs the same workflows with Claude-only
  independent review in a fresh session.
- **Engine choice is reversible if the core owns the domain model.** Keep workflow steps as plain
  functions over typed inputs and outputs, so moving between T3's engine, DBOS, or a plain
  Postgres state machine is an adapter change.
- **Checkpoint agent session ids before long steps.** Resume, don't restart, after crashes.
- **Observability starts as data you already have.** Use the step event table, JSONL agent
  streams and transcripts. Add an OTel Collector with `TRACEPARENT` propagation once runs are
  stable. Skip Langfuse on this host.
- **RAM budget.** DBOS adds nothing beyond the Node process. Hatchet adds one service. Restate's
  defaults would claim about 3.5 GiB unless tuned. About 18 GiB is available now (verified
  `free -g`), shared with about 10 project containers.

## Sources

Read this session:
- Absurd: https://github.com/earendil-works/absurd , https://earendil-works.github.io/absurd/concepts/
- DBOS: https://docs.dbos.dev/architecture , https://docs.dbos.dev/typescript/tutorials/workflow-communication , https://docs.dbos.dev/typescript/tutorials/workflow-management
- Restate: https://docs.restate.dev/references/server-config , https://docs.restate.dev/develop/ts/awakeables , https://docs.restate.dev/services/configuration
- Hatchet: https://docs.hatchet.run/self-hosting , https://docs.hatchet.run/self-hosting/hatchet-lite
- Inngest: https://www.inngest.com/docs/self-hosting
- Temporal: https://docs.temporal.io/self-hosted-guide/deployment
- Symphony: https://github.com/openai/symphony (SPEC.md, elixir/lib, cloned at be10a1b)
- Orchestrator.inc: https://github.com/OrchestratorInc/agent-orchestrator (docs/architecture.md, backend/internal, cloned at a5cc562)
- Gas Town: https://github.com/gastownhall/gastown (README, internal/, cloned at 94cc822); Beads README via GitHub API
- Vibe Kanban: https://github.com/BloopAI/vibe-kanban (cloned at 399a858), https://www.vibekanban.com/blog/shutdown
- READMEs via GitHub API: stravu/crystal, imbue-ai/sculptor, smtg-ai/claude-squad, langchain-ai/open-swe, ruvnet/ruflo, OpenHands/OpenHands
- Conductor: https://www.conductor.build/
- Claude Code: https://code.claude.com/docs/en/agent-teams , https://code.claude.com/docs/en/monitoring-usage , https://code.claude.com/docs/en/agent-sdk/observability (via search summary)
- Codex: https://learn.chatgpt.com/docs/config-file/config-advanced , https://github.com/openai/codex/blob/main/codex-rs/otel/README.md
- OTel GenAI: https://github.com/open-telemetry/semantic-conventions-genai (docs/gen-ai/gen-ai-agent-spans.md)
- Langfuse: https://langfuse.com/self-hosting , https://langfuse.com/self-hosting/deployment/docker-compose
- Phoenix: https://arize.com/docs/phoenix/self-hosting , https://arize.com/docs/phoenix/self-hosting/architecture
- GitHub Agent HQ: https://github.blog/news-insights/product-news/pick-your-agent-use-claude-and-codex-on-agent-hq/ (via search summary)
- Repo stats and licenses: GitHub REST API, 2026-11-29
