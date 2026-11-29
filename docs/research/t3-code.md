# T3 Code v0.1.13: integration and orchestration surface

Research date: 2026-11-29. Host: Work container. All findings are read-only.

## Summary

1. T3 has a real durable workflow engine. Workflows are TypeScript files in `~/.t3/workflows/*.ts` (or `T3CODE_WORKFLOWS`). The server hot-reloads them. They are not per project, not YAML, and not stored in the DB. Run state is in `statev2.sqlite`. [verified: binary source + docs]
2. The engine is `effect/workflow` on Effect v4 with an SQL-backed journal. The primitives are `step`, `step.try`, `agent`, `agent.try`, `ask`, `wait`, `sleep`, `invoke`, `within` (pools), `signal`/`signalAll`, `store`, `pullRequests.wait`, `title`/`tags`/`subject`, `stop`/`skip` and `onEnd`. Triggers are `every`, `daily`, `webhook`, `issues.opened` and `pullRequests.opened`. Parallelism is `Effect.all`. [verified]
3. An `agent` step runs a normal T3 thread. Its model is either a fixed `{ instanceId, model, options? }` or the project default. Nothing resolves a model by capability. Because the body is code, a step can compute the model from config at runtime. [verified: `WorkflowAgentThreads.ts`; the runtime computation is inferred]
4. Typed agent output is native. `returns: Schema` makes the agent call `t3_submit_output`. The engine validates the result and asks for corrections up to 2 times. [verified: `workflowAgent.ts`]
5. The feature is very new. The engine source was first committed on 2026-11-23. Its DB migrations 110 to 119 landed between 2026-11-25 and 2026-11-28. It is a Labs (beta) feature and is off here. [verified: git history, `effect_sql_migrations`]
6. External processes can drive T3 in three ways. The `t3 thread|workflow|project` CLI works on the host with no OAuth, because it mints a short bearer session from local DB access. The MCP endpoint `/mcp` takes OAuth or bearer. MCP Events (`io.modelcontextprotocol/events`) give poll, stream or webhook subscriptions for turn, approval, PR-watch and workflow milestones. [verified: `src/cli/thread.ts`; documented: outside-agents.md]
7. Agents inside threads get `delegate_task`, `t3_thread_launch` (worktree strategy, `outputSchema`), `schedule_task`, `watch_pull_request` and `orchestrator_capabilities` (live provider/model discovery). The workflow tool `t3_workflow` is hidden from threads and is exposed only to outside clients and the CLI. [verified: MCP schemas + `EnabledWhen` annotations]
8. Multi-account is supported. Several provider instances can share one driver (`providerInstances.<id>.driver`). Accounts are separated by `config.homePath` (`CLAUDE_CONFIG_DIR`, `CODEX_HOME`) or a Codex `shadowHomePath`. Default instance ids equal driver ids (`claudeAgent`, `codex`), which makes a `claudeAgent` reference portable to Personal. [verified + documented]
9. Linked environments are one-way, bounded by the link's access level, and opt-in through pairing codes. Work has `linkedEnvironmentsEnabled: true` but no links. No managed policy is installed. [verified: `t3 environment list`, `t3 policy show`]
10. Turning on `workflowsEnabled` is live and reversible. With an empty folder it only creates `~/.t3/workflows/`. The risk is that any file there runs arbitrary code inside the T3 server process. Agents in full-access threads can write that folder. [verified: `WorkflowRuntime.ts` gate; the risk is inferred]

## Method and sources

- CLI help: `t3 --help`, `t3 workflow * --help`, `t3 thread|project|environment|auth|policy * --help`.
- Compiled binary `~/.t3/runtime/versions/0.1.13/t3` (174 MB ELF). `strings` and `sqlite3` are not installed, so I extracted printable runs with Python. The binary embeds unminified server source with module markers such as `// src/workflows/workflow.ts`. Each module can be cut out between markers. Reproduce it like this:

  ```python
  import re
  d = open(T3_BINARY, 'rb').read()
  s = b'\n'.join(m.group(0) for m in re.finditer(rb'[\t\n\r\x20-\x7e]{8,}', d)).decode('latin-1')
  mods = [(m.start(), m.group(1)) for m in re.finditer(r'// (\.\./\.\./[^\n]+|src/[^\n]+)\n', s)]
  # each module spans from its marker to the next marker
  ```

  Modules read: `src/workflows/{api,workflow,workflowAgent,WorkflowAgents,WorkflowAgentThreads,triggers,stepServices,forgeApi,WorkflowRuntime,WorkflowEngine}.ts`, `packages/contracts/src/{workflow,settings,environmentHttp}.ts`, `src/persistence/Migrations/110..119_*.ts`, `src/cli/{thread,workflow,runningServer}.ts`, `src/mcp/{McpToolExposure,toolkits/workflow/tools}.ts`, `src/provider/*`, `src/policy/*`.
- Client bundles `WorkflowDefinitionEditor-Dz9R_AQV.js` and `_chat.workflows-DMDPC2mi.js`. These are UI only, with no schema or examples beyond what the server holds.
- SQLite `~/.t3/userdata/statev2.sqlite`, opened with `mode=ro`, schema only for the workflow tables, plus row counts.
- Official source and docs. The repo is `github.com/pingdotgg/t3code` (public). Its latest release `v0.1.13` was published 2026-11-26 and matches the binary. Docs read at tag v0.1.13:
  - https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/workflows.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.13/skills/t3-workflows/SKILL.md (the authoring reference, 392 lines)
  - https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/outside-agents.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/remote-access.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/managed-policy.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/providers-claude.md and `providers-codex.md`
  - https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/t3-json.md, `subagents.md`, `cli.md`
- The MCP tool schemas were loaded with ToolSearch. `orchestrator_capabilities` was called once (read-only).

Not done, on purpose: no setting changed, no workflow enabled, no thread or task started. `t3 workflow list|hooks|store list|questions` were run. Each one connected to `/mcp` and returned the "Workflows are off" error.

## 1. The durable workflow engine

### 1.1 Where definitions live and how they load

- Location: `workflowsDir: join(baseDir, "workflows")`, which is `~/.t3/workflows/`. The `T3CODE_WORKFLOWS` env var overrides it. It can name a folder or a single `.ts|.mts|.js|.mjs` file (`single` mode). [verified: `ServerConfig` paths and `definitionsOverride = String$6("T3CODE_WORKFLOWS")` in `WorkflowRuntime.ts`]
- The location is global per T3 home. Definitions are not per project and not in the DB. Agent steps name the project they run in (`project: "/abs/path"` or a project id). [verified]
- File rule: `DEFINITION_FILE = /^[A-Za-z0-9_][\w.-]*\.(ts|mts|js|mjs)$/`. The loader skips dot-files and subfolders, so shared helpers belong in a subfolder. Changing a helper needs a server restart. [verified + documented]
- Loading: each file is `import()`ed into the server process. The loader injects globals `T3`, `Effect`, `Schema`, `Option`, `Duration` and `Schedule`. A file registers workflows by calling `T3.workflow(...)` at top level or with `export default`. Loading must finish within 20 s (`LOAD_DEADLINE_MS = 2e4`). Files run with Node type stripping, so only erasable TypeScript works. A file must not `import "effect"`. It can import Node built-ins. [verified: `evaluate$1`; documented: SKILL.md]
- Hot reload: the server watches the folder. If a changed file fails to load, its last good version keeps running. The server rejects a change that defines the same `name@version` twice or removes a version that still has unfinished runs ("Keep that version until they end, or cancel them first."). [verified: `definitionProblems`]
- Editing in the app: the Workflows page has a **Definitions** editor, `saveWorkflowDefinition` and `deleteWorkflowDefinition`. Saving needs terminal access. The UI text says: "Every file in `<dir>` defines workflows. A change to one is picked up without a restart." [verified: client bundle; documented]
- Built-in or example workflows: none ship. `~/.t3/workflows` does not exist yet. The only examples are in the docs and in SKILL.md. [verified: `ls`, bundle grep]
- Do not confuse the plugin manifest field `workflows` ("Path to a workflows directory or .js file, relative to the plugin root") with T3 workflows. That field lives in the bundled `@anthropic-ai/claude-agent-sdk`. It describes Claude Code plugin workflows. [verified: module owner of that string]

### 1.2 Definition language

A workflow is code, not a declarative schema. The definition is `workflow(name, options, body)`.

`options` are strict: unknown keys throw. [verified: `checkOptions` in `workflow.ts`]

| Option | Meaning |
| --- | --- |
| `version` (required) | Integer. `name@version` is the engine tag. Bump it when the body changes while runs are live. |
| `payload` (required) | `Schema` for the input. Triggers fix it (`Tick`, `WebhookRequest`, `Issue`, `PullRequest`). |
| `returns` | `Schema` for the result. The default accepts any JSON. |
| `triggers` | `every(d)` (at least 1 min), `daily("HH:MM", {weekdays})`, `webhook(name, {key})`, `issues.opened({project, labels, query})`, `pullRequests.opened({project, query})`. |
| `resumeAfter` | Auto-resume delays for a paused run. The default is `["5 minutes","20 minutes","80 minutes"]`. |
| `asks` | Question kinds with labels, used to filter human gates. |
| `concurrency` | Maximum concurrent runs. Uses a pool named after the workflow. |
| `onEnd` | `(payload, {id, outcome, reason}) => Effect`. Cleanup that runs once on completed, stopped, skipped or cancelled. |

Body primitives. These are the exports of `src/workflows/api.ts`, verified:

```
agent, ask, cancel, daily, every, invoke, issues, pullRequests, runs, signal, signalAll,
skip, sleep, start, step, stop, store, subject, tags, title, wait, webhook, withdraw,
within, workflow, Tick, WebhookRequest, Issue, IssueDetail, PullRequest, PullRequestStanding,
Duration, Effect, Option, Schedule, Schema
```

How each step kind from the brief maps. All rows are verified in source unless the row says otherwise.

| Brief's step kind | T3 primitive | Notes |
| --- | --- | --- |
| Agent turn | `agent(name, {brief, project \| thread, returns?, model?, workspace?, runtimeMode?, interactionMode?, title?, environment?, issue?, timeout?, quiet?})` | Runs in a hidden regular thread. `agent.try` returns failure as data. |
| Shell command | No native kind. Use `step(name, {returns, retry?}, effect)` with your own Effect helper. | Node built-ins can be imported (documented). `node:child_process` should work, since the code runs in the server process (inferred). |
| Delegate | No dedicated primitive. An agent inside an `agent` step can call `delegate_task`. Use `invoke` or `start` for sub-workflows. | |
| Wait / signal | `wait(name, {returns, timeout?, channel?})`, `signal({runId, wait} \| {workflow, channel}, value, {id?, ttl?})`, `signalAll` | Early signals are buffered for 7 days by default (`DEFAULT_SIGNAL_TTL = days(7)`). |
| Human gate | `ask(name, {title, choices, kind?, data?, links?, timeout?})` | Choices can be `{value, description, requireReason}`. Returns `Option<{choice, reason?, answeredBy?, answeredAt?}>`. Answer from the UI "Needs you" tab, `t3 workflow signal`, or MCP `t3_workflow signal`. |
| Hooks / webhooks | `webhook(name, {key?})` trigger | Dedupes by delivery header (`x-github-delivery`, `x-gitlab-event-uuid`, `linear-delivery`, `webhook-id`, `idempotency-key`, ...). Limit 60 runs/min (`HOOK_RUNS_PER_MINUTE`). Bodies over 1 MiB are refused. The URL path carries the secret (`t3 workflow hooks`). |
| Store | `store.entry(key, Schema)`, `.get/.set/.delete/.update`, `store.entries(prefix)`, `store.transaction` | Shared across all workflows on the server. Table `workflow_store`. Only usable inside `step` or `onEnd`. |
| Sub-workflows | `invoke(name, def, payload, {key?})` waits for the child. `start(def, payload, {key, subject?})` is fire-and-forget. | The parent's cancel cascades to children. |
| Parallelism | `Effect.all([...], {concurrency: n})` | Shared caps with `within(pool, {limit}, body)`. `limit: 1` is a lock. |
| Retries | `step` `retry: {times, schedule}`. A paused run auto-resumes on `resumeAfter`. `agent` retries once when a turn dies, and asks for up to 2 output corrections (`CORRECTIONS = 2`). | An agent that gave up or timed out waits for a person. |
| Timeouts | `agent` `timeout` per attempt, `quiet` idle grace, `wait`/`ask` `timeout` | Timeouts are checked about every 15 s (`SWEEP_EVERY = seconds(15)`). |
| Conditions | Plain TypeScript in the body | The body must be deterministic between primitives (replay rule). |
| Forge actions | `issues.list/read/comment/setState/create`, `pullRequests.list/read/comment/act`, `pullRequests.wait(name, pr, {until: "checks"\|"merged"\|"closed"})` | Uses the project's configured tracker and host credentials. |

Example from the official docs (`release.ts`):

```ts
const { workflow, step, ask, stop, title } = T3;
export default workflow(
  "release",
  { version: 1, payload: Schema.Struct({ name: Schema.String }) },
  Effect.fn(function* (payload) {
    yield* title(`Release ${payload.name}`);
    const notes = yield* step("notes", { returns: Schema.String }, Effect.succeed("3 fixes"));
    const answer = yield* ask("ship", { title: `Ship ${payload.name}? ${notes}`, choices: ["Ship", "Hold"] });
    if (Option.isNone(answer) || answer.value.choice !== "Ship") return yield* stop("held back");
    return { shipped: payload.name };
  }),
);
```

### 1.3 Persistence and resume across restarts

- Engine: `engineWorkflow(definition)` builds an `effect/workflow` `Workflow`. Its tag is `name@version` and its idempotency key is the run `key`. It is annotated `SuspendOnFailure`. When at least one definition is registered, the engine is `ClusterWorkflowEngine` on effect cluster with `runnerStorage: "sql"`. Its default table prefix is `cluster_` (`cluster_messages`, `cluster_replies`). [verified: `WorkflowEngine.ts` `layer$133`, `SqlMessageStorage` `prefix ?? "cluster"`] Those tables do not exist yet. They should appear in `statev2.sqlite` on first registration. [inferred: the same `SqlClient`]
- T3's own tables already exist. Migrations 110 to 119 were applied while workflows were off. The tables are `workflow_runs`, `workflow_steps`, `workflow_waits`, `workflow_mail`, `workflow_marks`, `workflow_signals`, `workflow_triggers`, `workflow_hooks`, `workflow_store`, `workflow_run_references` and `workflow_pool_places`. All have 0 rows. [verified: read-only schema]
- Key schema points:
  - `workflow_runs(run_id PK, workflow, version, engine_tag, idempotency_key, status, pauses, held, input_json, parent_run_id, parent_wait, engine_pruned_at, tags_json, subject_*)` with `UNIQUE(workflow, idempotency_key)`, so the same key means the same run across versions.
  - `workflow_steps(run_id, name, kind, status, attempts, thread_id, environment_id, result_json, said, turn_id)`.
  - `workflow_waits(..., schema_json, request_json, deadline, watch_json, woke_json)`. The schema comment for `woke_json` says "kept until the run is past it, so a wake lost to a crash is redone".
- Replay model. Every named primitive is journaled. After a restart or a wake, the body replays from the top, and completed primitives return their stored values. Names must be unique in a run across all kinds. [documented: SKILL.md rule 1-2; verified: `claim()` throws on duplicate names]
- Agent steps survive restarts. The engine watches the turn outside the run ("an engine that stops while an agent works is not held up by it"). The thread id is derived from `sha256(runId/step/round)`, so a re-run step reuses the same thread or turn id. [verified: `workflowAgent.ts` comment, `WorkflowAgentThreads.idOf`]
- Status values: `running`, `waiting`, `paused`, `completed`, `stopped`, `skipped`, `cancelled`. A run is `retired` when its version is no longer registered. [verified: `WorkflowRunStatus`]
- Caveat: "Runs only advance while the server that started them is online." [documented: workflows.md]

### 1.4 Binding agent steps to providers and models

From `WorkflowAgentThreads.start`, verified:

```js
const modelSelection = input.model === void 0
  ? resolveNewThreadModelSelection({ defaultSelection: defaults.defaultModelSelection,
      fallbackSelection: defaults.fallbackModelSelection, providers: ..., projectId, ... }).selection
  : { instanceId: ProviderInstanceId.make(input.model.instanceId), model: input.model.model, ...options };
if (modelSelection === void 0) fail("Project ... has no default model. Give the agent step a `model`.")
```

- The binding is fixed per call: `model: { instanceId, model, options? }`, otherwise the project or environment default with a fallback. No capability query is built in. The workflow API cannot reach `orchestrator_capabilities`. [verified]
- Because `model` is plain data built at runtime, a workflow can read a role-to-model map from `store` or from a file inside a `step`, then pass it on. That separates "reviewer" from "codex/gpt-6.2-sol" per environment. [inferred]
- `agent.try` makes fallback chains possible, for example "try model A, else model B". SKILL.md documents that pattern. [documented]
- `environment: <linkedEnvId>` runs the thread on a linked machine. The run itself stays local. [verified: `elsewhere()` and `linked.start`]
- `workspace: { type: "worktree", baseRef, startFromOrigin }` isolates the checkout per agent. [documented; verified: it is passed through as `workspaceStrategy`]

### 1.5 Control surfaces for runs

- CLI: `t3 workflow start <name> --input <json> --key <key>`, plus `list [--status|--tag|--subject]`, `show <run>`, `resume`, `cancel --reason`, `signal <json> --run --wait | --workflow --channel [--id]`, `withdraw`, `questions [--kind]`, `hooks`, `store list|set|delete`. All accept `--json`. [verified: help output]
- MCP: `t3_workflow` with `action` set to one of `list|read|questions|store|hooks|start|signal|resume|cancel|withdraw|store_set|store_delete`. It is annotated `Destructive` and `EnabledWhen: hiddenFromThreads`. Only outside clients and the CLI see it. Agents in T3 threads do not. [verified: `toolkits/workflow/tools.ts`]
- Events: milestone types `workflow.run_started`, `workflow.needs_input`, `workflow.input_resolved`, `workflow.run_paused`, `workflow.run_resumed` and `workflow.run_ended`, with filters by `workflows`/`workflowRunIds`. [verified: contracts `MilestoneEventType`]
- UI: the Workflows page has "Needs you", "Running" and "All" tabs. It shows the agent thread for each step. The mobile app shows runs about an issue or PR (`WorkflowRunsAbout`). [verified: bundle strings; repo path]

## 2. MCP tool surface for agents inside T3

`orchestrator_capabilities` returns live discovery data. The output on Work, trimmed:

```
inheritedProviderInstanceId: claudeAgent, inheritedModel: claude-opus-5-5, runtimeMode: full-access
providers:
  codex       (driver codex)      ready  models gpt-6.2-sol, gpt-6.2-astra, gpt-6.1-*, gpt-6-* ; reasoningEffort low..ultra
  claudeAgent (driver claudeAgent) ready models claude-opus-5-5, claude-sonnet-5-5, claude-fable-5-2, claude-haiku-5-5 ; effort, ultracode, fastMode
  opencode    (driver opencode)   ready  models emcap/qwen-coder
  cursor, grok, antigravity, fx, kiro, muse, pi: "Provider instance is disabled."
features: appOwnedSubagents, asyncPolling, cancellation, batchThreadCreation (max 20),
          threadManagement, incrementalThreadRead, scheduledTasks
```

Each provider entry also has `canRunChildTask` and `canRunCrossProviderChildTask`. It takes `environmentId`, so it can query a linked machine. This is the native capability-discovery primitive. [verified: call result]

Parameters that matter for orchestration (verified from the loaded schemas):

- `delegate_task`
  - Takes `task` (required), `title`, and `role` (`implementation|research|review|design|test|general`).
  - `mode` is `async` (default) or `wait` (at most 45 s, see `timeoutMs`).
  - `isolation` is `shared` or `worktree` ("new prepared checkout from the parent commit").
  - `target: {providerInstanceId, driverKind, model, options, projectId, environmentId}`.
  - It also takes `runtimeMode` (cannot exceed the parent's), `interactionMode` and `clientRequestId` (idempotency).
  - Results come back through `task_status` (`workState`: working, waiting_for_children or result_available) and `task_cancel`.
  - Hidden from outside clients. It works only for agents running inside T3.
- `t3_thread_launch` creates a top-level thread.
  - Main fields: `projectId` or `scratch`, `modelSelection {instanceId, model, options}`, `runtimeMode`, `interactionMode`, `message`, `outputSchema` (JSON Schema), `clientRequestId`.
  - `workspaceStrategy {type: root | worktree | existing_worktree, baseRef, branch, startFromOrigin, worktreePath, repositories}`.
  - `environmentId`.
  - `delegatedFrom` and `workflowRun {environmentId, runId, workflow, step}` link the thread to its parent or to a workflow step.
  - Usable by outside clients.
- `t3_thread_send` takes `mode`: `auto`, `queue`, `steer` or `restart`. It also takes `freshContext` and `outputSchema`. `t3_thread_wait` takes `untilOutput` and `untilDelegatedWorkSettled`. `t3_thread_read` takes `messages|activity` with paging.
- `t3_submit_output {json}` lets an agent return data that matches the schema its message gave. It is hidden from outside clients. This is how `agent(..., {returns})` and `--output-schema` get typed results.
- `schedule_task` creates scheduled prompts with no turn active. Schedules are `interval` (at least 60000 ms), `fixed_time`, `once` or `webhook`. Webhooks support `filters`, `signature` (HMAC header, encoding, prefix, `secretRef`) and `dedupe`. Other fields: `bindToCurrentThread`, `freshSession`, `projectId`, `environmentId`. Stored in table `scheduled_tasks`, which holds `model_selection_json`, `workspace_strategy_json` and `thread_mode`.
- `watch_pull_request {url | host+repository+number, until: checks | merged}` wakes the thread on failed checks, passed required checks, new comments or reviews, conflicts, and merge or close. It is hidden from subagents. Agent-facing `pull_request_*` and `ci_logs`/`ci_rerun` tools exist but are `hiddenWithoutForge`. They are not exposed on Work now. [verified: `EnabledWhen` map]
- `t3_queue` manages queued messages (list, read, edit, cancel, reorder, promote_to_steer).
- `t3_workflow_stop` is **not** about T3 workflows. It stops a running *Claude Code* Workflow-tool coordinator in a thread (`subagentId` from `t3_thread_read` activity). It is backed by `Adapters/claudeWorkflowProgress.ts`. [verified]
- Environments: `t3_environment_links`, `t3_environment_link` (shows a card, never takes a code in chat), `t3_environment_unlink` and `t3_environment_read`. They are `hiddenWhileLinksOff`.
- Worktrees: `t3_worktree_list`, `t3_worktree_status`, and `t3_worktree_handoff` (moves the current thread into a new worktree branch).

Tool exposure rules: `DIRECT_TOOLS = {orchestrator_capabilities, delegate_task, task_status, tool_search}` are always listed. Other tools load through `tool_search`. [verified: `McpToolExposure.ts`]

## 3. CLI and API for an external orchestrator

### 3.1 Host CLI (`t3 thread`, `t3 project`, `t3 workflow`)

- `t3 thread start [flags] <project> <message|->`
  - Flags: `--title`, `--generate-title`, `--provider <instanceId>`, `--model <slug>`, `--option id=value` (repeatable), `--worktree <base>`, `--branch`, `--output-schema <file>`, `--wait`, `--json`.
  - With `--wait`, exit codes are: 1 when the run fails, 2 when it waits for an answer.
- `t3 thread send <thread> <message> [--output-schema --wait --json]` queues the message as the next turn.
- `t3 thread show <thread> [--messages N --json]` and `t3 thread list [--project] [--json]`.
- `t3 project add <path> [--title] [--track <folder>]`, plus `remove` and `rename`. The CLI has no `list`. Listing goes through MCP `t3_project_list`, which the CLI uses internally.
- Auth model. The CLI reads `userdata/server-runtime.json` (origin `http://127.0.0.1:3773`). It calls `EnvironmentAuth.issueMcpClientSession({access: "full-access", client: {deviceType: "bot"}})` directly against the local auth store. It then calls the server's `/mcp` with `Authorization: Bearer <token>` and revokes the session when done. Any process running as the T3 user on the host can therefore drive T3 with no OAuth. [verified: `withThreadTools` in `src/cli/thread.ts`] The `t3 workflow` commands use the same path (`tools.call("t3_workflow", ...)`).
- Results: `--wait --json` prints the reply and the typed `output`. This gives an external orchestrator start, message, read result and typed output from a subprocess. [verified: help + source; not executed, because it would start real turns]

### 3.2 MCP over HTTP

- Endpoint: `https://<environment-address>/mcp`. OAuth works for Claude Code, Codex, ChatGPT and other OAuth MCP clients. Example: `claude mcp add --transport http t3 https://<addr>/mcp` then `claude mcp login t3`. Access levels are read-only, supervised or full. Managing workflow runs needs full access. Sign-ins last 30 days. [documented: outside-agents.md]
- Bearer: `t3 auth session issue [--scope ...] [--ttl] [--token-only]` issues scoped bearer tokens. Scopes include `orchestration:read`, `orchestration:operate`, `settings:write`, `providers:manage`, `filesystem:*`, `terminal:*`, `source-control:write` and others. [verified: help] Whether such a token passes `/mcp` the way an MCP-client session does is unverified (see Open questions).
- Events: MCP Events (`io.modelcontextprotocol/events`) support poll, stream, or HTTPS webhook subscriptions. Leases last up to 1 h. The latest 1,000 milestones are buffered in memory. Local webhook targets need `T3CODE_MCP_WEBHOOK_ALLOWED_HOSTS`. [documented] The filter takes milestone `types`, `projectIds`, `threadIds`, `workflows`, `workflowRunIds` and `includeSubagentChildren`. [verified: contracts]
- Tools that only work inside T3: `delegate_task`, `create_threads`, `request_secret`, `html_render`, `preview_*`, `device_*` and `t3_worktree_handoff`. Outside clients use `t3_thread_launch` with `t3_thread_wait`/`t3_thread_read`. [documented + verified]
- The REST surface (`EnvironmentHttpApi`) covers auth, pairing, OAuth, connect, voice and PR diff. The thread or workflow API is not REST. Effect RPC over WebSocket serves the web client. MCP is the supported automation surface. [verified: endpoint list in `environmentHttp.ts`]

### 3.3 Answer to "can an external orchestrator do it?"

Start threads: yes. Send messages: yes. Read results, including typed output: yes. Get events: yes. Start, signal and answer workflow runs: yes. The paths are the host CLI, `/mcp` over OAuth or bearer, and MCP Events. [verified/documented as labelled above]

## 4. Provider instances and multiple accounts

- Schema: `providerInstances: Record<ProviderInstanceId, { driver, displayName?, accentColor?, environment?: [{name, value | secret, sensitive}], enabled?, config? }>`. Mutations are `create`, `upsert` or `remove`. The default instance id equals the driver id (`defaultInstanceIdForDriver = driver => ProviderInstanceId.make(driver)`). [verified: contracts `ProviderInstanceConfig`]
- Drivers: `codex`, `claudeAgent`, `cursor`, `grok`, `opencode`, `antigravity`, `fx`, `kiro`, `pi`, `muse` and `acpRegistry`. Each has a probe cache at `~/.t3/caches/<driver>.json`. On Work, `claudeAgent` (2.1.332), `codex` (0.172.0) and `opencode` (2.4.2) are ready and authenticated. The rest are disabled or not installed. [verified: cache files, `managed-policy.md` list]
- Current Work `settings.json` has one override, `providerInstances.opencode {driver: "opencode", enabled: true}`. `claudeAgent` and `codex` run as implicit default instances. `defaultModelSelection = {instanceId: "claudeAgent", model: "claude-opus-5-5", effort high}`. Other values: `defaultThreadEnvMode: "worktree"`, `linkedEnvironmentsEnabled: true`. [verified]
- Two accounts of one provider: yes.
  - Claude: add a second `claudeAgent` instance with `config.homePath`. It maps to `CLAUDE_CONFIG_DIR` (`HOME_VARIABLES` maps `claudeAgent -> CLAUDE_CONFIG_DIR`). "Existing threads can only switch between Claude instances sharing the same config directory."
  - Codex: `config.homePath` maps to `CODEX_HOME`. `config.shadowHomePath` ("Account-specific Codex home. Keeps auth.json separate while sharing state from CODEX_HOME") lets two accounts continue the same threads.
  - [verified: `ClaudeSettings`/`CodexSettings` schema, `managedProviders.ts`; documented: providers-claude.md, providers-codex.md]
- Credential storage (paths only):
  - Provider logins live in each CLI's own home: `~/.claude` / `CLAUDE_CONFIG_DIR`, and `~/.codex/auth.json` / `CODEX_HOME`.
  - T3 server secrets live in `~/.t3/userdata/secrets/` (mode 0700), for example `server-signing-key.bin`, `mcp-oauth-signing-key.bin`, `cloud-*` (T3 Connect), `dpop-proof-*`, and `files/`.
  - Settings credential fields can hold `op://` 1Password references through `secretProviders`. Masked fields are flagged `settingsSecret` and are never sent to clients in plain text.
  - Auth sessions live in the DB (`AuthSessions`, `server-owner.sqlite`).
  - [verified: `ls -la` without reading values, settings contract; documented: secrets.md]
- Portability note: a workflow or delegate target written as `instanceId: "claudeAgent"` resolves on both Work and Personal, because default ids equal driver ids. `codex` resolves only where the Codex driver exists. [inferred from the default-id rule]

## 5. Worktrees, linked environments, managed policy

### Worktrees

- New worktrees go under `~/.t3/worktrees/<project>/...` (`worktreesDir: join(baseDir, "worktrees")`). Six project folders exist on Work. A per-machine "Worktree location" setting can move them. [verified + documented]
- Strategies come from `t3_thread_launch.workspaceStrategy`, `delegate_task.isolation: "worktree"`, `agent({workspace})`, and `t3 thread start --worktree <base> --branch`. Each worktree is a new checkout from `baseRef`. Uncommitted edits are not copied. [verified: schemas]
- `t3.json` in a repo sets `scripts` with `runOnWorktreeCreate`, `runOnSettle` and `stopOnSettle`. It also sets `defaultThreadEnvMode`, `worktreeSubmodules`, `worktreeSparsePatternsPath`, and `worktreeLayout {create, remove}`, which needs approval. Setup scripts are skipped for agent-initiated worktrees below Full access. [documented: t3-json.md]
- Cleanup is off by default. It is configured under Settings, Worktrees, Cleanup, and it never removes active or shared worktrees. [documented]

### Linked environments and Personal/Work isolation

- What linking does: agents on the source machine get to launch, message, delegate to and manage threads on the target. They are capped by the link's `--access` (`read-only|approval-required|auto-accept-edits|auto|full-access`) and by their own thread mode. Below Full access, linked agents can modify only threads they started, and they skip project setup scripts. [documented: remote-access.md]
- How links behave:
  - Links are one-way (a back link is optional) and do not chain.
  - They expire after 30 days of inactivity.
  - They need the Labs toggle on **both** machines plus a pairing code from the target (`t3 pair` / `t3 auth pairing create`).
  - A link shows on the target as an Authorized client that can be revoked.
  - [documented; verified: `t3 environment link --help`]
- Current state on Work: `linkedEnvironmentsEnabled: true` and "No linked environments". [verified: settings, `t3 environment list`]
- Isolation guidance. Personal stays unreachable from Work as long as nobody runs `t3 pair` on Personal and nobody links it. The access boundary is the pairing code. Turning `linkedEnvironmentsEnabled` off on either side "refuses new links, calls over links and tasks on another machine". [verified: settings comment] A second, client-side exposure exists. Work's T3 Connect is "on · your T3 account". If Personal signs into the same T3 Connect account, any browser or phone on that account sees both environments. The per-client "Load balancing" setting can then pick a host for new threads in shared projects. That is a UI convenience, not an agent bridge. [documented; the Personal side is unverified, since Personal is off-limits]

### Managed policy

- `t3 policy show` reports: "No managed policy on this machine. Every setting belongs to the user." The policy file on Linux is `/etc/t3code/policy.json`. It loads only at startup, and T3 refuses to start on an invalid policy. [verified + documented]
- The policy can set or lock any settings path. `t3 policy settings` lists `workflowsEnabled = false`, `linkedEnvironmentsEnabled = false`, `providerInstances = {}` and `defaultRuntimeMode = "full-access"`.
- Limits: `maxRuntimeMode`, `clients`, `connect`, `webhookTasks` (disables scheduled-task and workflow webhooks), `previewTunnel`, `worktreeLayoutCommands`, `telemetry`, `providers.allowedDrivers`, `providers.instances` (pin env vars, `binaryPath`, `launchArgs`) and `updates`. [verified: `t3 policy settings`; documented]
- Use for the factory: a policy file can encode per-environment invariants. Examples: lock `linkedEnvironmentsEnabled: false` on Personal, or allow only `["claudeAgent"]` there. Writing it needs root and a T3 restart. [inferred]

## 6. What `workflowsEnabled` changes

- Default `false` ("Beta: durable workflows from the workflows folder of the T3 home. Off runs none of them."). [verified: settings schema]
- The toggle is live. `WorkflowRuntime.layer` subscribes to settings changes: `changes.pipe(map(s => s.workflowsEnabled), runForEach(gated.turn))`. Turning it on builds the runtime in a new scope. Turning it off closes that scope and swaps in the `off` service, which refuses every call with the "Workflows are off" message. No server restart is needed. [verified: `gate()`] Editing `settings.json` by hand should be picked up by the settings file watcher. [inferred; the docs present it as the headless method]
- What happens on enable:
  1. `fileSystem.makeDirectory(~/.t3/workflows, {recursive: true})` runs. [verified: `make$98`]
  2. If there are no definitions and no `workflow_runs` rows ever, it boots the `disabled` service ("This server defines no workflows yet."). No cluster engine and no new tables. [verified: `boot`]
  3. Once a valid file exists, it registers the definitions and starts the cluster engine. That creates `cluster_*` tables in `statev2.sqlite` [inferred]. It also starts the 15 s sweep, the 1 min trigger and forge polling, webhook routes, and schedule triggers.
  4. No migrations are needed. The `workflow_*` tables already exist. [verified]
- Disabling again: "Existing runs pause while disabled and resume when re-enabled." [documented] Run rows persist in the DB. [verified: the scope close does not delete rows]
- Reversibility: high. Set it back to false, then delete `~/.t3/workflows` and any rows if wanted. The `cluster_*` tables would stay. They are harmless. [inferred]
- Safety considerations:
  - Workflow files run **arbitrary code inside the T3 server process** with the T3 user's privileges, and they hot-reload without review. Full-access agents on this host run as the same user and can write `~/.t3/workflows/`. An agent could therefore install a persistent, triggerable program (cron or webhook). Treat that folder as privileged, for example as a git-managed directory with review, and keep agents out of it by convention or path policy. [inferred from the loader design]
  - Webhook triggers expose a secret-in-path URL on whatever origin the server has. Work uses T3 Connect. `limits.webhookTasks: false` disables those webhooks. [documented]
  - `issues.opened` and `pullRequests.opened` triggers poll forges once a minute with project credentials. [documented]
  - The feature is 6 days old (first engine commit 2026-11-23, 10 commits on `workflow.ts`). Expect schema and API churn across `t3 update`. The `version` and replay rules make in-flight runs fragile across engine upgrades. [verified: GitHub commit history]

## Open questions

1. Does a token from `t3 auth session issue --scope orchestration:operate ...` authenticate at `/mcp`, or does `/mcp` accept only `issueMcpClientSession` tokens (subject `MCP_CLIENT_SUBJECT`) and OAuth? Test with a short-TTL token once writes are allowed.
2. Exact `cluster_*` tables and their growth. Pruning rules exist (`PRUNE_AFTER = hours(1)`, `engine_pruned_at`), but I could not observe them while workflows are off.
3. Does a hand edit of `settings.json` toggle workflows live, or does it need `t3 service restart`? The source shows a live subscription to setting changes. File-watch behaviour was not verified.
4. Can a workflow `step` spawn processes (`node:child_process`) safely inside the server? Are there timeouts or sandboxing? I found none in the loader.
5. Do Personal's T3 Connect account and settings match Work's? I did not check, by constraint.
6. Is the `t3-workflows` skill on `main` ahead of v0.1.13? Pin to the installed version's docs.
7. How does a `returns` agent step behave with OpenCode or non-Claude drivers? It depends on the driver supporting the `t3_submit_output` tool call.

## Implications for the factory

- **Reuse T3 workflows as the durable executor, but keep the factory's workflow model above them.** T3 already gives a journaled, restart-safe engine with agent steps, typed outputs, human gates (`ask`), signals, pools, sub-workflows, PR waits, forge actions and webhooks. That covers most of the vertical slice (intent, plan, implement, review, remediate, verify, PR) without new infrastructure. It is Labs, 6 days old, and runs arbitrary code in-process, so the factory should generate or own the `.ts` files from its own role-based definitions instead of hand-writing logic against an API that may churn.
- **Model binding must be resolved per environment at run time.** T3 binds `{instanceId, model}` per step and has no capability routing. Keep a per-environment role map, for example `implementer`, `reviewer` and `cross-reviewer`, mapped to `{instanceId, model, options}`. Store it in `workflow_store` or a config file read in a `step`. Fill it from `orchestrator_capabilities` output, which can be captured by an agent step or offline. On Personal the reviewer maps to a second `claudeAgent` session or instance. On Work it maps to `codex`. Default instance ids (`claudeAgent`, `codex`) make this map small.
- **Independent review in single-provider environments is supported natively.** Each `agent` step without `thread` is a fresh thread, which means a fresh session. A second `claudeAgent` instance with its own `CLAUDE_CONFIG_DIR` gives account-level separation if wanted.
- **T3 should not become a mandatory dependency of the core logic.** The brief forbids that for Codex and Claude, and the same reasoning applies to T3's beta engine. Keep a thin adapter: factory core, then `T3WorkflowAdapter` (writes and starts `.ts` workflows, answers `ask` via `t3_workflow signal`), with a fallback `T3ThreadAdapter` (`t3 thread start --worktree --output-schema --wait --json`). The thread adapter alone is enough for a minimal slice and needs no Labs flag.
- **The human interaction layer comes for free.** `ask` questions surface in T3's "Needs you" tab on web, desktop and mobile. Agent threads are inspectable and steerable live. That satisfies "T3 stays the primary interactive interface".
- **Observability hooks exist.** Workflow and thread milestones are available through MCP Events (stream or webhook). Run and step state is queryable (`t3 workflow show --json`, `workflow_runs`/`workflow_steps`). The server trace is at `~/.t3/userdata/logs/server.trace.ndjson`.
- **Isolation.** Keep Work and Personal unlinked. Consider locking `linkedEnvironmentsEnabled: false` and `webhookTasks` by policy on Personal. Do not rely on cross-environment linking for fallback, which matches "no automatic cross-environment fallback".
- **Enabling workflows is a reversible, live toggle.** Before enabling, decide who may write `~/.t3/workflows/`. That folder becomes server-executed code.
