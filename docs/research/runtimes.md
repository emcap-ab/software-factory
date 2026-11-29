# Agent runtimes: Claude Code 2.1.332 and Codex CLI 0.172.0 as headless workers

Research date 2026-11-29, host `hecloud-work` (Work container). Every claim carries a label:
**verified** (how), **documented** (URL), or **inferred**. Run artifacts live in the session scratchpad
and are not durable. The scripts are small and are described inline so they can be rerun.

## Summary

1. Both CLIs run headless with structured output, resumable sessions, token usage, and tool policy. The common adapter contract is small and real: prompt + cwd + instructions + tool policy + JSON Schema in, then final JSON + session id + usage + exit status out (verified by real runs on both).
2. Claude: `claude -p --output-format json|stream-json --json-schema <schema> --session-id <uuid> | --resume <id>`. The result sits in `structured_output`, and `total_cost_usd`, `usage` and `modelUsage` come with it. `--max-turns` works but is hidden from `--help` (verified).
3. Codex: `codex exec --json --output-schema <file> -o <file>` and `codex exec resume <thread_id>`. `turn.completed.usage` carries tokens and no cost. `codex app-server` (JSON-RPC over stdio, unix socket or ws) is the richer surface, with threads, turns, `turn/interrupt`, `outputSchema` per turn, token-usage and rate-limit notifications (verified with a live stdio session).
4. Schema dialects differ. Codex rejects any schema that is not OpenAI strict mode (`additionalProperties:false`, every property required), with HTTP 400 and exit 1. Claude accepts general JSON Schema. The adapter must emit the strict subset (verified).
5. Cancellation differs, and this matters most for the adapter. Claude on SIGTERM exits 143 in about 1 s, kills the Bash process tree and keeps the session resumable. Codex on SIGTERM, on SIGINT, on process-group kill, and even on app-server `turn/interrupt` leaves the running shell command orphaned, because it runs in its own session. Run each worker in its own cgroup (a systemd scope or a container) and kill the cgroup. A `systemctl --user stop` on the scope reaps setsid'd children (verified).
6. Isolation under subscription auth. `--bare` refuses OAuth ("Not logged in"). `--setting-sources project,local --strict-mcp-config --tools ...` keeps OAuth but drops user plugins, hooks and MCP: 6 tools instead of 139, 2.4 s, 239 MB (verified). With `--setting-sources` set that way, Claude stops auto-loading `AGENTS.md`, and a `CLAUDE.md` containing `@AGENTS.md` restores it (verified). Codex loads `AGENTS.md` root to cwd natively (verified).
7. Resources: peak tree RSS per run is about 240 to 400 MB for Claude and 225 to 260 MB for Codex. Memory allows dozens of concurrent workers on 20 GiB. Rate limits are the binding constraint. **Claude's 7-day window is at 90 % used today** (`rate_limit_event`, verified). Codex's weekly window is at 22 %.
8. Rate-limit reporting: Claude emits `rate_limit_event` (five_hour and seven_day utilization) in stream-json only. Codex reports it through app-server `account/rateLimits/read` and `account/rateLimits/updated`, and in rollout files. `codex exec --json` does not report it (verified).
9. Terms. Running the **unmodified** official CLIs under the operator's own subscription for his own work fits the published allowances (Claude: `setup-token` for "CI pipelines and scripts"; OpenAI: ChatGPT auth for "trusted scripts... private CI runners"). Both vendors still recommend API keys for automation. Neither allows extracting or intermediating subscription tokens or evading usage limits (documented).
10. CLIProxyAPI (router-for-me/CLIProxyAPI, MIT, about 59.7k stars) is not installed here. It extracts subscription OAuth credentials into an API proxy with multi-account round-robin. That conflicts with Anthropic's "may not collect, store, or intermediate Claude.ai credentials" and with OpenAI Services Agreement 3.3(i), "configure the Services to avoid Usage Limits". **Recommendation: do not use it.** Drive the official binaries instead, and switch to API keys when volume or users grow.

## Test setup

- Throwaway repo: `git init` in the scratchpad with one committed `README.md`. Cheapest models: Claude `--model haiku --effort low` (resolved to `claude-haiku-5-5`). Codex `-m gpt-6-luna -c model_reasoning_effort=low -c service_tier=default`.
- This agent runs inside a T3-spawned Claude Agent SDK child (`CLAUDE_CODE_ENTRYPOINT=t3-code`, `CLAUDE_AGENT_SDK_VERSION=0.3.321`). Every probe ran through a wrapper that unsets the `CLAUDE_CODE_*` child-session variables, so it behaves like a fresh top-level launch.
- `measure.py` samples the process tree's RSS every 100 ms and reports wall time, peak tree RSS and peak single-process RSS. `cancel_probe.py` waits for a `sleep 47` grandchild, sends a signal, then reports the exit code and any orphans. `appserver_probe.py`, `appserver_interrupt.py` and `appserver_list.py` are minimal JSON-RPC clients for `codex app-server --listen stdio://`.
- Claude refuses to load `CLAUDE.md` or `AGENTS.md` under a session scratchpad path. Debug log: "not loading ... it ... is in a session's scratchpad". Instruction-file tests therefore ran in a temp directory under `docs/research/`, deleted right after (verified: `ls -a` shows only `BRIEF.md` afterwards).
- Auth state, read without printing secrets: Claude `authMethod: claude.ai`, `subscriptionType: team` (Team plan, so the Commercial Terms govern it). Codex `auth_mode: chatgpt`, plan `self_serve_business_prolite` (ChatGPT Business, so the OpenAI Services Agreement governs it). No `ANTHROPIC_*` or `OPENAI_*` keys in the environment (verified: `claude auth status`, key names of `auth.json`, `env`).

## 1. Claude Code 2.1.332

### Headless invocation and output

| Concern | Flag / field | Evidence |
|---|---|---|
| Non-interactive | `-p/--print`, prompt as argument or stdin (10 MB cap) | verified `--help`. Cap documented at code.claude.com/docs/en/headless |
| Stdin | Without `< /dev/null`, `-p` waits 3 s for stdin and warns | verified (first run: 8.0 s wall against 1.0 s `duration_ms`) |
| Output | `--output-format text\|json\|stream-json`. Stream needs `--verbose`. `--include-partial-messages` for token deltas | verified |
| Result fields | `type:result`, `subtype` (`success`, `error_max_turns`, ...), `is_error`, `result`, `structured_output`, `session_id`, `num_turns`, `total_cost_usd`, `usage{input,output,cache_*}`, `modelUsage{<model>:{costUSD,contextWindow,...}}`, `permission_denials[]`, `terminal_reason`, `subagent_stats`, `credential_expires_at` | verified (`c1.json`) |
| Error detection | Check `is_error`, not `subtype`. A `--bare` run with no API key returned `subtype:"success"`, `is_error:true`, `result:"Not logged in · Please run /login"`, exit 1 | verified |
| Exit codes | 0 on success, 1 on run failure (max turns, auth), 143 on SIGTERM | verified |
| Stream events | `system/init` (tools, mcp_servers, plugins, skills, agents, permissionMode, `capabilities[]`), `system/hook_started`/`hook_response`, `assistant`, `user`, `rate_limit_event`, `result`. Also `system/api_retry` with `error` ∈ {`rate_limit`, `overloaded`, ...} | verified for the listed types. `api_retry` documented at code.claude.com/docs/en/headless |

### Structured output

`--json-schema '<schema>'` with `--output-format json`. The result appears in `structured_output`, and `result` holds the same JSON as text (verified: `{"ok":true,"files":1}`). If the run ends without valid output, `structured_output` is absent (documented, headless page). `format` keywords are not enforced (documented). Inside workflows, `agent(prompt, {schema})` retries validation up to 5 times (`MAX_STRUCTURED_OUTPUT_RETRIES`) (documented, code.claude.com/docs/en/workflows).

### Sessions

- `--session-id <uuid>` pins the id up front. The adapter can then choose ids itself, which is good for idempotent retries (verified: `session_id` echoed `11111111-...`).
- `--resume <id|name|transcript.jsonl>` resumes and remembered the prior turn's answer (verified). `-c/--continue` resumes the most recent in cwd. `--fork-session` gives a new id on resume. `--no-session-persistence` writes nothing (verified, `-p` only).
- Transcripts are stored at `~/.claude/projects/<cwd-slug>/<session-id>.jsonl` (verified, session `3333...` present after SIGTERM).
- On resume, `total_cost_usd` is the conversation's cumulative total (documented, headless page).

### Limits and budgets

- `--max-turns N` is accepted although `--help` does not list it. With `--max-turns 1` and a 2-tool task the result was `subtype:error_max_turns`, `terminal_reason:max_turns`, exit 1 (verified). Oddity: one run with `--max-turns 5` reported `num_turns:6` and succeeded, so turn counting is not strictly the cap (verified, unexplained).
- `--max-budget-usd <amount>` is listed, `-p` only (verified in `--help`). It stops background work when reached (documented).
- No wall-clock timeout flag exists. `BASH_DEFAULT_TIMEOUT_MS` sets per-command timeouts. `-p` waits up to 10 min for background work, tuned with `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` (documented).
- `total_cost_usd` appears even under subscription and is a list-price estimate (`costBasis:"list"` verified; "client-side estimates" documented).

### Permissions and tool policy

- `--permission-mode` choices: `acceptEdits`, `auto`, `bypassPermissions`, `manual`, `dontAsk`, `plan` (verified `--help`). `-p` starts in Manual (`permissionMode:"default"` in init) when nothing sets a mode (verified). In Manual `-p`, calls that need approval are denied (documented).
- `--permission-prompts host|none`: `none` denies anything that would prompt and removes `AskUserQuestion` (verified `--help`, documented).
- `--allowedTools`/`--disallowedTools` use rule syntax, e.g. `Bash(git diff *)`. A non-matching call is denied, logged in `permission_denials[]`, and the run continues (verified: `Bash(git ls-files*)` did not match `git -C ... ls-files | wc -l`).
- `--tools "Read,Bash,..."` restricts the built-in tool set. `""` means none (verified: init `tools` listed exactly 6).
- `--restricted` removes code-running tools and ignores user/project/local settings (verified `--help`).
- The harness itself blocks some patterns. A standalone `sleep 47` was rejected with "Blocked: standalone sleep" (verified). The factory should expect such harness-level policy on top of its own.

### Settings layering

Precedence, highest first: managed, then `--settings <file|json>`, then `.claude/settings.local.json`, then `.claude/settings.json`, then `~/.claude/settings.json`. Lists such as `permissions.allow` merge across scopes (documented, code.claude.com/docs/en/settings). `--setting-sources user,project,local` selects which file scopes load (verified `--help`). `-p` silently skips invalid settings files (verified `--help` text). `-p` also runs a project's hooks and `.mcp.json` servers without a trust dialog (documented, headless page). That is a supply-chain risk when running on untrusted repos.

### Isolation from the operator's personal setup (important for portability)

The default `-p` loaded 139 tools: user plugins (pstack, discord, mods), 21 claude.ai MCP connectors, user hooks (`SessionStart:resume` hooks fired) and 79 skills (verified `system/init`).

| Mode | Auth | Result | Evidence |
|---|---|---|---|
| `--bare` | API key or `apiKeyHelper` only, no OAuth | "Not logged in", exit 1 | verified |
| `--setting-sources project,local --strict-mcp-config --tools '<list>'` | OAuth works | tools = list, mcp = [], only builtin plugins, 20 bundled skills, 2.36 s wall, 239 MB | verified |
| `--safe-mode` | OAuth works | disables CLAUDE.md, skills, plugins, hooks, MCP | `--help` only |
| `CLAUDE_CONFIG_DIR=<dir>` | separate login per dir | full separation | documented, authentication page |

Under a subscription, the second row is the practical isolation recipe. `--bare` is the recommended default for scripts and "will become the default for `-p` in a future release" (documented). Once that happens, subscription-authenticated workers must pass explicit flags to opt out.

### Instruction files

- `CLAUDE.md` (and `.claude/CLAUDE.md`, `CLAUDE.local.md`) load from cwd ancestors (verified: GAMMA codeword quoted).
- `AGENTS.md` loads via the builtin plugin `cc-plugin-agents-md` with **default** setting sources (verified: ALPHA quoted). It does **not** load with `--setting-sources project,local` (verified: NONE). A `CLAUDE.md` containing the line `@AGENTS.md` loads it under either setting (verified). Portable recipe: repos keep `AGENTS.md` as the source of truth, plus a one-line `CLAUDE.md` import.
- `--append-system-prompt[-file]` and `--system-prompt[-file]` handle per-task instructions (verified `--help`).

### Hooks, subagents, skills, plugins, MCP

- Hooks are configured in settings `hooks`. Stream-json shows them as `hook_started`/`hook_response` (verified). `--include-hook-events` emits all lifecycle events (verified `--help`). `PreToolUse` hooks can allow or deny, including the `Workflow` tool (documented, workflows page).
- Subagents: `--agents '<json>'` defines them inline, `--agent <name>` picks the main agent. `subagent_stats` in the result counts spawned, failed and refused (verified field). `--forward-subagent-text` forwards subagent text in stream-json (verified `--help`).
- Skills: user skills come from `~/.claude/skills`, project skills from `.claude/skills`, plus plugin skills. `/skill-name` in a `-p` prompt expands (documented, headless page). `--disable-slash-commands` turns all of them off (verified `--help`).
- Plugins: `--plugin-dir <path>` or `--plugin-url <zip>` load one for a single session (verified `--help`). Load errors appear in `system/init.plugin_errors` (documented).
- MCP: `--mcp-config <files|json>` with `--strict-mcp-config`. Init reports `mcp_servers[]` and `mcp_server_errors[]` (verified/documented). `claude mcp serve` exposes Claude Code itself as an MCP server (verified `claude mcp --help`).
- Sandbox: `"sandbox": {"enabled": true}` with `sandbox.filesystem.{allowWrite,denyWrite,allowRead,denyRead}` and `sandbox.network.{allowedDomains,deniedDomains,strictAllowlist}`. It uses bubblewrap and socat on Linux and is off by default (documented, code.claude.com/docs/en/sandboxing). Init reported `sandbox_enabled:false` (verified).

### Workflow tool (dynamic workflows)

It exists in this version (verified: `Workflow` in init `tools`). A workflow is a JavaScript script built from `agent()`, `pipeline()`, `parallel()`, `phase()` and `log()`, with optional per-agent `schema`. It runs up to 16 concurrent agents (`CLAUDE_CODE_WORKFLOW_MAX_CONCURRENT_AGENTS` raises it to 256) and 1,000 agents per run. Saved scripts live in `.claude/workflows/` or `~/.claude/workflows/`. Resume replays saved agent results within the same session. It is available in `claude -p` and the Agent SDK when `Workflow` is allowed by a permission rule, auto mode, bypass, or a hook. The `ultracode` keyword does not trigger from `-p`. A workflow under `-p` does **not** pause at a usage limit, so the affected agents fail instead. Disable with `disableWorkflows` or `CLAUDE_CODE_DISABLE_WORKFLOWS=1` (all documented, code.claude.com/docs/en/workflows). It is Claude-only, so the factory must not depend on it for core orchestration (inferred from the portability constraint).

### Claude Agent SDK

TypeScript `@anthropic-ai/claude-agent-sdk` (npm latest 0.3.332, verified `npm view`) and Python `claude-agent-sdk`. "A library that runs the Claude Code binary" with the same tools, hooks, sessions, permissions and plugins. It adds `canUseTool` callbacks, `interrupt()`, typed messages and `managedSettings` (documented, code.claude.com/docs/en/agent-sdk/overview). T3 drives Claude exactly this way: its long-lived child runs `claude --output-format stream-json --verbose --input-format stream-json ...` (verified `ps`). The SDK adds in-process permission callbacks and streaming input over `-p`, but under the hood it is the same binary and protocol. The adapter can start on `claude -p` and move to the SDK only if it needs live permission brokering (inferred).

### Auth modes and permitted headless use

- Precedence: cloud provider, then `ANTHROPIC_AUTH_TOKEN`, then `ANTHROPIC_API_KEY` (always used in `-p` when present), then `apiKeyHelper`, then `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`, one year, "for CI pipelines and scripts"), then `ant` profiles, then `/login` subscription OAuth. Credentials live in `~/.claude/.credentials.json` (0600) on Linux (documented, code.claude.com/docs/en/authentication).
- The Team plan falls under the Commercial Terms, while Free, Pro, Max and Ultra fall under the Consumer Terms (documented, code.claude.com/docs/en/legal-and-compliance).
- Quoted from the same page. "OAuth authentication is intended exclusively for purchasers of Claude Free, Pro, Max, Ultra, Team, and Enterprise subscription plans and is designed to support ordinary use of Claude Code and other native Anthropic applications." Developers building products, Agent SDK included, "should use API key authentication". "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users. Moreover, developers may not collect, store, or intermediate Claude.ai credentials or session tokens". This "does not ... prevent an end user from signing in to the unmodified Claude Code binary with their own Claude subscription". "Advertised usage limits for Pro, Max, and Ultra plans assume ordinary, individual usage of Claude Code and the Agent SDK." Anthropic "may [enforce] without prior notice."
- Agent SDK page: "Unless previously approved, Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK" (documented, code.claude.com/docs/en/agent-sdk/overview).
- Reading (inferred): a single-operator, self-hosted factory driving the unmodified `claude` binary under the operator's own Team seat for his own repos is the case the docs carve out. It is not "offering" login to third parties, and `setup-token` exists for scripts. The "ordinary use" language makes heavy 24/7 fan-out a grey zone. The safe scaling path is a Console API key, billed per token. The factory should treat the credential as an environment capability: `subscription-oauth` or `api-key`.

## 2. Codex CLI 0.172.0

### `codex exec`

| Concern | Flag / field | Evidence |
|---|---|---|
| Prompt | argument, or stdin with `-`. Stdin is appended as a `<stdin>` block when both are given. Without `< /dev/null` it prints "Reading additional input from stdin..." | verified |
| JSON events | `--json`: `thread.started{thread_id}`, `turn.started`, `item.started`/`item.completed` (`agent_message`, `command_execution{command,aggregated_output,exit_code,status}`, ...), `turn.completed{usage}`, `turn.failed{error}`, `error` | verified |
| Usage | `turn.completed.usage = {input_tokens, cached_input_tokens, cache_write_input_tokens, output_tokens, reasoning_output_tokens}`. No cost field. **On `exec resume` the numbers are the thread's cumulative total** (54,423 = 36,253 earlier + 18,170 this turn) | verified |
| Structured output | `--output-schema <file>` plus `-o/--output-last-message <file>`. The final `agent_message` and the `-o` file both held `{"ok":true,"files":1}` | verified |
| Schema dialect | Strict only. A schema without `additionalProperties:false` failed with `invalid_json_schema ... required to be supplied and to be false when strict is true`, `turn.failed`, exit 1 | verified |
| Sandbox | `-s read-only` (exec default) `\| workspace-write \| danger-full-access`. `--dangerously-bypass-approvals-and-sandbox`. `--add-dir` | verified `--help`. Default documented at learn.chatgpt.com/docs/non-interactive-mode |
| Approvals | exec has no `-a` flag and never prompts (inferred from `--help` plus runs). The top-level `-a on-request\|never`. App-server `approvalPolicy`: `untrusted\|on-request\|never\|{granular:{...}}` | verified schema |
| Cwd | `-C/--cd`. `--skip-git-repo-check` is needed outside git. `--worktree` creates a managed worktree | verified `--help` |
| Persistence | `--ephemeral` writes no session files. Rollouts otherwise go to `~/.codex/sessions/YYYY/MM/DD/rollout-*-<thread_id>.jsonl` | verified |
| Isolation | `--ignore-user-config` (auth still from `CODEX_HOME`), `--ignore-rules`, `--strict-config`, `-c key=value`, `--enable/--disable <feature>` | verified `--help`. Whether `--ignore-user-config` also skips `~/.codex/hooks.json` is untested |
| Resume | `codex exec resume <thread_id\|name> [prompt]` or `--last`. Resume does **not** accept `-s`/`-C`. Put them before `resume` (`codex exec -s workspace-write resume <id>`) or use `-c sandbox_mode=...` | verified (`unexpected argument '-s'`). Ordering documented |
| Review | `codex exec review --uncommitted\|--base <branch>\|--commit <sha>` | verified `--help` |
| Hooks | User hooks in `~/.codex/hooks.json` run on every exec and app-server turn (6 hook events in one probe turn). Trust is pinned by hash in `config.toml`. `--dangerously-bypass-hook-trust` | verified |

### `codex app-server`

The richer integration surface. JSON-RPC 2.0 over `--listen stdio://` (default), `unix://PATH` or `ws://IP:PORT`, with optional capability-token or JWT auth for ws (verified `--help`). `generate-json-schema` and `generate-ts` emit the protocol (verified: 110 client requests, 87 server notifications, 10 server-to-client requests).

- Lifecycle: `initialize`, then `initialized`, then `thread/start {cwd, sandbox, approvalPolicy, model, baseInstructions, developerInstructions, ephemeral, config}`, then `turn/start {threadId, input[], effort, outputSchema, sandboxPolicy, approvalPolicy, cwd, model}`. Notifications follow: `turn/started`, `item/started`, `item/agentMessage/delta`, `item/completed`, `thread/tokenUsage/updated {total,last,modelContextWindow}`, `account/rateLimits/updated`, `turn/completed {turn.status}` (verified live: structured answer `{"ok":true,"files":1}`).
- Control: `turn/interrupt {threadId, turnId}` gives `turn/completed status:"interrupted"` in 0.01 s (verified). `turn/steer`, `thread/resume`, `thread/fork`, `thread/compact/start`, `thread/revert`, `review/start` (schema).
- Approvals arrive as server requests (`item/commandExecution/requestApproval`, `item/fileChange/requestApproval`, `item/permissions/requestApproval`, `item/tool/requestUserInput`). The host can broker them, the analogue of Claude's `canUseTool` (schema).
- Account: `account/rateLimits/read` returned `primary {usedPercent:22, windowDurationMins:10080, resetsAt}`, `planType`, `rateLimitResetCredits.availableCount:5` (verified). `account/usage/read` and `model/list` are also available.
- Discovery: `skills/list` (75 skills: user and system scopes, including `~/.codex/skills` and plugin caches), `hooks/list`, `plugin/list`, `mcpServerStatus/list` (verified first two).
- A daemon is running: `codex app-server --listen unix://` (pid 12513, up 15 days, 93 MB RSS). The control socket is linked at `~/.codex/app-server-control/`. A `codex app-server proxy` from an SSH session is attached (verified `ps`. That the proxy is a remote Codex client is inferred). `exec --remote <addr>` can reuse a running server (verified `--help`).
- The TypeScript SDK `@openai/codex-sdk@0.172.0` wraps `codex exec --experimental-json` with `--output-schema` and `resume` (verified by grepping the packed `dist`).

### MCP server mode, profiles, AGENTS.md, skills

- `codex mcp-server` does **not** exist in 0.172.0. The subcommand list lacks it, `codex mcp-server --help` falls through to top-level help, and the binary has no `mcp-server` string (verified). `codex mcp list|get|add|remove|login|logout` manages client-side MCP servers (verified). The integration surface is app-server.
- Profiles are v2. `-p <name>` layers `$CODEX_HOME/<name>.config.toml` over the user config (verified `--help`). Precedence, highest first: CLI/`-c`, then project `.codex/config.toml` root to cwd (only for **trusted** projects), then profile, then `~/.codex/config.toml`, then cloud-managed, then `/etc/codex/config.toml`, then defaults. `requirements.toml` constrains (documented, learn.chatgpt.com/docs/config-file/config-basic.md).
- AGENTS.md: global `~/.codex/AGENTS.override.md` or `AGENTS.md`, then each directory from project root to cwd (`AGENTS.override.md`, then `AGENTS.md`, then `project_doc_fallback_filenames`), concatenated root first, capped by `project_doc_max_bytes` (32 KiB) (documented, learn.chatgpt.com/docs/agent-configuration/agents-md). Run from `sub/`, Codex reported "ALPHA, BETA" (root plus subdir), and it ignored `CLAUDE.md` (verified).
- Skills come from `$CWD/.agents/skills` up to `$REPO_ROOT/.agents/skills`, `$HOME/.agents/skills`, `/etc/codex/skills`, and system skills (documented, learn.chatgpt.com/docs/build-skills.md). `~/.codex/skills` is also discovered (verified via `skills/list`). `SKILL.md` frontmatter needs `name` and `description`, the same format as Claude skills (documented). One skill tree under `.agents/skills` plus `.claude/skills` can therefore serve both runtimes (inferred).

### Auth modes and permitted automation

- Modes: ChatGPT sign-in ("subscription access"), API key ("standard API pricing"), and access token (`codex login --with-access-token`). Credentials sit in `~/.codex/auth.json` or the OS keyring (verified `--help`. Documented at learn.chatgpt.com/docs/auth).
- Quoted from learn.chatgpt.com/docs/auth: "Use API key authentication for programmatic Codex CLI workflows, such as CI/CD jobs." "API keys are still the recommended default for automation." "Access tokens are intended for trusted scripts, schedulers, and private CI runners." "Treat `~/.codex/auth.json` like a password".
- From learn.chatgpt.com/docs/non-interactive-mode: `codex exec` reuses saved CLI auth by default. Use `CODEX_API_KEY=... codex exec` per run. ChatGPT-managed auth in CI is "advanced", for when "you specifically need to run as your Codex account". "Do not use this workflow for public or open-source repositories." Do not set `OPENAI_API_KEY` or `CODEX_API_KEY` as a job-level env var where repo code runs.
- The plan is ChatGPT Business, under the OpenAI Services Agreement. §3.1: "Customer will not share Account access credentials or individual login credentials between multiple users." §3.3(h): "circumvent any rate limits or restrictions or bypass any protective measures". §3.3(i): "violate or circumvent Usage Limits or otherwise configure the Services to avoid Usage Limits" (documented, openai.com/policies/services-agreement). The consumer Terms of Use say the same for individuals and add "Automatically or programmatically extract data or Output" (documented, openai.com/policies/row-terms-of-use).
- Reading (inferred): the operator's own ChatGPT login driving the official `codex` binary on his private runner is within "trusted scripts... private CI runners". Sharing that login across users, or pooling accounts, is not.

## 3. Side by side and the adapter contract

| Capability | Claude Code 2.1.332 | Codex 0.172.0 |
|---|---|---|
| Headless run | `claude -p "<prompt>" < /dev/null` | `codex exec "<prompt>" < /dev/null` |
| Event stream | `--output-format stream-json --verbose` | `--json` (exec), or app-server notifications |
| Single result | `--output-format json` gives `.result` | `-o <file>` (last message) |
| Structured output | `--json-schema '<json>'` gives `.structured_output` (full JSON Schema) | `--output-schema <file>` (strict subset only), or `turn/start.outputSchema` |
| Session id | `.session_id`. Pre-set with `--session-id <uuid>` | `thread.started.thread_id` (server-assigned) |
| Resume | `--resume <id>`, `-c`, `--fork-session` | `codex exec resume <id>`, `--last`, `codex exec fork`. App-server `thread/resume`, `thread/fork` |
| No persistence | `--no-session-persistence` | `--ephemeral` |
| Cwd | process cwd, plus `--add-dir` | `-C <dir>`, `--add-dir`, `thread/start.cwd` |
| Model / effort | `--model`, `--effort low..max`, `--fallback-model` | `-m`, `-c model_reasoning_effort=`, `turn/start.effort` |
| Extra instructions | `--append-system-prompt[-file]`, `--system-prompt[-file]` | `-c developer_instructions=...` (inferred key), `thread/start.developerInstructions/baseInstructions` |
| Instruction files | `CLAUDE.md` ancestors. `AGENTS.md` only with user setting source or `@AGENTS.md` import | `AGENTS.md` and `AGENTS.override.md`, root to cwd |
| Tool policy | `--permission-mode`, `--allowedTools`, `--disallowedTools`, `--tools`, `--permission-prompts none` | `-s read-only\|workspace-write\|danger-full-access`, approval policy, execpolicy `.rules` |
| OS sandbox | opt-in `sandbox.enabled` (bubblewrap) | always on unless `danger-full-access` |
| Turn cap | `--max-turns N` (hidden) | none |
| Spend cap | `--max-budget-usd` (estimate) | none (`token_budget` feature under development) |
| Usage | `.usage`, `.modelUsage`, `.total_cost_usd` (cumulative on resume) | `turn.completed.usage` (cumulative on resume), `thread/tokenUsage/updated {total,last}` |
| Rate limits | `rate_limit_event` (stream-json): `five_hour`, `seven_day` utilization, `resetsAt`, status | app-server `account/rateLimits/read` and `/updated`, rollout `token_count.rate_limits` |
| Cancel | SIGTERM gives exit 143 and kills Bash tree. SIGINT ends turn. SDK `interrupt()` | SIGTERM/SIGINT/`turn/interrupt` stop the agent but **orphan running commands** |
| Isolation from user setup | `--setting-sources project,local --strict-mcp-config` (OAuth ok). `--bare` (API key only) | `--ignore-user-config --ignore-rules`, or separate `CODEX_HOME` |
| Hooks | settings `hooks`. `--include-hook-events` | `~/.codex/hooks.json` (hash-trusted) |
| Subagents | `--agents <json>`, Task tool, Workflow tool | `multi_agent` features, custom agents |
| Skills | `.claude/skills`, `~/.claude/skills`, plugins | `.agents/skills`, `~/.agents/skills`, `~/.codex/skills` |
| MCP client | `--mcp-config`, `--strict-mcp-config` | `codex mcp add`, `config.toml [mcp_servers]` |
| Serve as MCP | `claude mcp serve` | none (no `mcp-server` in 0.172.0) |
| Long-lived protocol | Agent SDK, or `--input-format stream-json` | `codex app-server` (JSON-RPC) |
| Built-in review | `claude ultrareview` (cloud) | `codex exec review --base/--commit/--uncommitted` |

### Minimal common contract

```
RunRequest {
  runtime: "claude" | "codex"            // chosen by environment capability map, not by workflow
  prompt: string
  cwd: AbsPath                           // a dedicated git worktree per run
  instructions?: string                  // appended system/developer text
  toolPolicy: "read-only" | "workspace-write" | "full"   // mapped per runtime below
  schema?: StrictJsonSchema              // OpenAI-strict subset; valid for both
  model?: string; effort?: "low"|"medium"|"high"|"xhigh"|"max"
  resume?: SessionId
  limits: { wallClockMs: number; maxTurns?: number }
}
RunResult {
  status: "ok" | "error" | "max_turns" | "cancelled" | "timeout" | "schema_invalid" | "rate_limited"
  sessionId: SessionId
  output?: unknown                       // parsed against schema
  text?: string
  usage: { inputTokens, cachedInputTokens, outputTokens, reasoningTokens?, costUsdEstimate? } // per-run delta
  rateLimit?: { window: string; utilization: number; resetsAt: number }
}
```

Mapping notes:
- `toolPolicy`. read-only becomes Claude `--permission-mode dontAsk --tools Read,Grep,Glob` and Codex `-s read-only`. workspace-write becomes Claude `--permission-mode acceptEdits --allowedTools <list>` (or `dontAsk` with explicit allows) plus `sandbox.enabled`, and Codex `-s workspace-write`. full becomes `bypassPermissions` and `danger-full-access`, only inside an outer container (inferred mapping).
- `usage` must be a per-run delta. Both runtimes report cumulative totals on resume, so the adapter subtracts the previous snapshot it stored.
- `sessionId`. Claude lets the adapter choose it (`--session-id`). Codex assigns it, so the adapter records it from `thread.started` before anything else.
- Cancel and timeout. The adapter owns the wall clock and runs each worker in its own cgroup (`systemd-run --user --scope --unit=sf-<run>` or a container), then kills the cgroup. For Claude, SIGTERM first for a clean transcript. For Codex, SIGINT or `turn/interrupt` first, then the cgroup kill to reap orphaned commands.
- Isolation. Pass explicit flags so the operator's personal plugins, hooks and MCP never leak into factory runs, and inject the factory's own skills and MCP explicitly.

## 4. Concurrency and resources

Measured peak RSS, process tree sampled every 100 ms, single trivial runs:

| Run | Wall | Peak tree RSS | Peak single |
|---|---|---|---|
| Claude haiku, full user env, 1 turn | 4.5 to 11 s | 387 to 400 MB | ~300 MB |
| Claude haiku, isolated flags | 2.4 s | 239 MB | 239 MB |
| Codex luna exec, 1 tool call | 9.1 s | 262 MB | 233 MB |
| Codex exec resume | 5.9 s | 226 MB | 226 MB |
| Long-lived T3 Claude session (this parent) | n/a | 430 MB | 430 MB |
| Codex app-server daemon, idle | n/a | 93 MB | 93 MB |

- What limits these numbers: they are trivial runs. Real runs add tool children (test runners, builds) that dwarf the agent process, and long sessions grow with context. The 3 s stdin wait inflates the first Claude row (verified by comparison with `< /dev/null`). Budget about 0.5 GB per agent plus the workload's own build memory. On 20 GiB the agent processes themselves allow about 20 to 30 concurrent workers before build tooling (inferred).
- Rate limits bind first. Claude Team: `five_hour` 2 %, `seven_day` 90 % (`allowed_warning`, threshold 0.75), overage disabled at org level (verified `rate_limit_event`). Codex Business: weekly primary 22 %, no secondary, 5 reset credits (verified `account/rateLimits/read`).
- At the limit, Claude emits `system/api_retry` with `error:"rate_limit"` and eventually an error result. Workflows under `-p` fail rather than pause (documented). Codex sets `rateLimitReachedType` and fails the turn (schema field. Behavior at the limit was not tested, deliberately).
- Claude Workflow runtime: 16 concurrent agents by default (documented). Claude's own subagent concurrency limit shows in `subagent_stats.refused.concurrency_limit` (verified field).
- Codex holds SQLite state in `~/.codex` (`state_5.sqlite`, `thread_history_1.sqlite` 252 MB, `logs_2.sqlite`). Many concurrent processes share it, guarded by lock files (verified `ls`. Contention under load is untested).

## 5. CLIProxyAPI

- What it is: github.com/router-for-me/CLIProxyAPI, MIT, about 59.7k stars, latest v8.1.8 (2026-11-27). A Go proxy server that "provides OpenAI/Gemini/Claude/Codex/Grok compatible API interfaces" backed by CLI subscription OAuth logins: "OpenAI Codex support (GPT models) via OAuth login", "Claude Code support via OAuth login", "Multiple accounts with round-robin load balancing", "Claude Code multi-account load balancing", "OpenAI Codex multi-account load balancing". The ecosystem around it advertises "use your Claude Code & ChatGPT subscriptions with AI coding tools - no API keys needed" (verified: `gh repo view` and README).
- Installed here: **no**. Nothing on PATH (`cliproxyapi`, `cli-proxy-api`, variants), no docker container or image, no user or system systemd unit, nothing matching under `~` to depth 4, nothing listening on its usual port 8317, and no `ANTHROPIC_BASE_URL` in Claude settings, Codex config or shell rc files (verified).
- ToS risk, Anthropic: very high. It takes Claude.ai OAuth tokens out of the official client and serves them to arbitrary clients. That is exactly "collect, store, or intermediate Claude.ai credentials or session tokens", and its requests do not come from "the unmodified Claude Code binary". Multi-account round-robin defeats per-account limits. Anthropic states it may enforce "without prior notice" (documented, legal-and-compliance page). For a Team-plan org seat, enforcement could hit the organization, not only the operator (inferred).
- ToS risk, OpenAI: high. Pooling accounts violates Services Agreement §3.1 (credential sharing) and §3.3(i) ("configure the Services to avoid Usage Limits"). Even a single-account proxy uses Codex OAuth tokens outside Codex's own surfaces, which OpenAI's docs never sanction. They recommend API keys for automation (documented).
- **Recommendation: do not use CLIProxyAPI.** For the factory, drive the official binaries (`claude -p` or the Agent SDK, `codex exec` or app-server) under each environment's own login, one operator, one seat. Personal runs Claude only, so its review independence comes from separate sessions, which needs no proxy. If throughput outgrows subscription limits, or anyone besides the operator triggers runs, switch that environment to API keys (`ANTHROPIC_API_KEY` / `CODEX_API_KEY`). Both vendors name API keys as the default for automation, so the move is policy-clean (documented). A model-agnostic HTTP gateway is legitimate only over API keys (e.g. `ANTHROPIC_BASE_URL` to a gateway that holds Console keys, documented at code.claude.com/docs/en/authentication).

## Open questions

- Does `codex exec --ignore-user-config` also skip `~/.codex/hooks.json` and plugin hooks? Untested. The alternative is a factory-owned `CODEX_HOME`, which needs its own device-code login.
- Does `features.interrupt_on_cancel` (under development) or a future version fix Codex's orphaned commands? With `--enable interrupt_on_cancel` the orphan still survived (verified), so cgroup kill stays required.
- `--max-turns` is undocumented in `--help`, and one run exceeded its cap (`num_turns:6` with cap 5). Treat it as a soft guard, and keep the wall clock as the hard one.
- Does T3 drive Codex through the running app-server daemon or by spawning its own? That belongs to the T3 integration research. This doc only verified that T3 drives Claude over stream-json.
- How hard is Anthropic's "ordinary use" line for a single operator's 24/7 automated fan-out on a Team seat? Not resolvable from public docs. Ask Anthropic sales, or move heavy volume to API keys.
- Behavior at an actual rate-limit wall (event shapes, retry timing) was not exercised. That would burn quota, and Claude's weekly window is already at 90 %.

## Implications for the factory

1. Build one adapter interface with two drivers, Claude CLI and Codex exec, each a subprocess with JSON in and JSON out. Start with `claude -p --output-format stream-json` and `codex exec --json`. Move a driver to the Agent SDK or app-server only when live approval brokering or steering is needed. Neither runtime is linked into the core, which satisfies "neither Codex nor Claude may be a mandatory dependency".
2. Use one schema dialect, OpenAI strict JSON Schema, for every structured step: plan, review verdict, verification report. It validates on both runtimes. Validate again in the adapter, because Claude does not enforce `format`.
3. Give each run a fresh git worktree, a cgroup scope, an adapter-enforced wall clock, and an adapter-chosen run id. Kill the scope on cancel or timeout. This is the only verified way to stop Codex commands from leaking.
4. Isolation is mandatory. Factory runs must not inherit the operator's personal plugins, hooks and MCP (Discord, Orca hooks, claude.ai connectors). Pass explicit flags and inject factory skills and MCP explicitly, so Work and Personal behave the same.
5. Keep instructions portable. Repos carry `AGENTS.md` plus a one-line `CLAUDE.md` with `@AGENTS.md`, and skills live in a tree both runtimes discover (`.agents/skills`, mirrored or linked into `.claude/skills`).
6. Make quota visible. Ingest Claude `rate_limit_event` and Codex `account/rateLimits` into scheduling, and pause or route work before a window is exhausted. Today Claude's weekly window is at 90 %, which argues for preferring Codex for bulk work on Work right now.
7. Model the credential as part of the environment profile: `subscription-oauth` or `api-key` per provider. No proxying of subscription tokens. Switching to API keys is a config change, not a code change.
