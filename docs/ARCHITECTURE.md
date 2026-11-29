# Architecture

Status: proposed, 2026-11-29. Decisions are recorded in `docs/adr/`. Evidence is in `docs/research/`.

## In one paragraph

The factory is a set of durable T3 Code workflows plus a small, runtime-neutral core library and
a version-controlled engineering harness. A workflow is deterministic control flow: it decides
which stage runs next, enforces caps and gates, and records evidence. Intelligence happens only
inside agent steps, which T3 runs as ordinary threads on whichever runtime the environment profile
binds to that step's role. Completion is decided by deterministic gates, an independent review and
acceptance checks the implementer never saw, never by the implementer's own report. Philip talks to
the factory through T3: he starts runs from a thread (`/factory`), answers questions in the
Workflows "Needs you" tab, and accepts the result by merging a draft PR.

## Why this shape

- **Reuse before build.** T3 v0.1.13 already has a durable workflow engine with journaled steps,
  agent steps with schema-checked output, human questions, waits, pools, retries, timeouts,
  PR-check waits and issue triggers (`docs/research/t3-code.md`). A spike on an isolated T3 server
  proved the parts we depend on: shell gates in a step, a typed agent in a worktree, a reviewer on
  another provider checking out the implementer's branch, a question surviving a restart with no
  completed step re-run (`spikes/t3-workflow-spike.ts`, `.audit/decisions.tsv`).
- **No OSS orchestrator fits.** Half the repos are on Azure DevOps, and most orchestrators replace
  T3 as the interface (`docs/research/orchestration.md`).
- **Verification must be independent.** Published factories mostly grade their own work. The ones
  that verify for real (SWE-bench, Harbor) hide the acceptance tests from the agent
  (`docs/research/factories.md`).

## Responsibilities and where each lives

| Responsibility | Owner | Notes |
| --- | --- | --- |
| Intent and intake | `/factory` skill in a T3 thread, later `issues.opened` triggers | The skill turns a request into a validated run payload and calls `factory start`. Clarifying questions happen there, while Philip is present. |
| Specification and acceptance criteria | `spec` stage (agent, read-only) | Output: `Spec` with numbered acceptance criteria (AC-1..n), non-goals, risks and blocking questions. |
| Planning and decomposition | `plan` stage (agent, read-only) | Output: `Plan` that pins interfaces, files, test approach. Large work is split into child runs via `invoke`. |
| Workflow orchestration | T3 workflow engine running the factory's workflow files | Deterministic state transitions, caps, pools, timeouts, retries, cancel, pause, resume. |
| Agent execution | T3 agent steps (threads) | Runtime chosen by role binding. Every agent step is a fresh session unless it continues the implementer's thread for remediation. |
| Context and knowledge | Harness layers: global standards, capability briefs, repo `AGENTS.md` and `.factory.json` | Briefs are composed from small files. Repos stay the system of record. |
| Engineering harness | `harness/` in this repo | Global standards, capability briefs, policies, handoff schemas. |
| Workspace isolation | T3 worktrees per agent step; gates run in a `systemd-run` scope with a scrubbed environment | One branch per run. Reviewers check out the implementer's branch in their own worktree. |
| Model and provider selection | Environment profile + live availability from T3 provider status | `resolveBindings()` is a pure, tested function. Workflows never name a provider. |
| Verification and quality gates | `gates` step (deterministic), `review` stage (independent agent), `accept` stage (hidden checks + independent judge) | A missing outcome is a failure. |
| Human escalation | T3 `ask` questions | Only for genuine ambiguity, caps reached, and sensitive operations. Each question carries a short summary and links. |
| Delivery | `deliver` step owned by the orchestrator | Pushes the branch and opens a draft PR with the evidence. Agents never hold forge credentials. Never merges. |
| Observability and improvement | Run records (`metrics.jsonl`), evidence bundles, `factory report`, `factory eval` | Self-improvement proposals arrive as PRs to this repo, never as live edits. |

## Components

```
software-factory/                 version-controlled, identical in Work and Personal
  harness/
    global/standards.md           engineering standards every brief includes (~100 lines)
    capabilities/*.md             one brief per capability: spec, plan, implement, review, remediate, accept, investigate
    policies/*.md                 definition of done, review, escalation, sensitive paths
  src/                            runtime-neutral core (TypeScript, erasable syntax, unit-tested)
    model.ts                      domain schemas: RunInput, Spec, Plan, ImplReport, Review, Verdicts, RunRecord
    profile.ts                    environment profile + role resolution with the independence rule
    repo.ts                       repo config (.factory.json) loading with defaults
    gates.ts                      deterministic command runner (scope, scrubbed env, timeout, log capture)
    briefs.ts                     brief composition from harness files
    evidence.ts                   run directory, evidence bundle, metrics record
    t3.ts                         the only module that touches T3 primitives
  workflows/                      T3 bindings, one file per workflow type
  profiles/                       example environment profiles (no secrets)
  bin/factory                     doctor | install | start | status | report | eval
  evals/                          task suite and runner

~/.config/software-factory/       per environment, not shared
  config.json                     which profile, factory home, state dir, limits
~/.local/state/software-factory/  per environment, not shared
  runs/<runId>/                   evidence bundle, gate logs, hidden acceptance checks
  metrics.jsonl                   one record per finished run
~/.t3/workflows/factory-*.mjs     built by `factory install`, self-contained bundles
```

`factory install` bundles each workflow with the core into one file (ADR-0006). T3 hot-reloads
top-level files, but not helper modules, so bundling keeps every change restart-free.

## Run lifecycle (feature workflow)

```
intake ─► prepare ─► spec ─► [ask: blocking questions] ─► plan ─► acceptance-author (hidden)
   ─► implement ─► gates ◄──────────────┐
                    │ fail (≤3) ─► remediate
                    ▼ pass
                  review ─► must-fix? ─► remediate ─► gates ─► re-review (≤3 rounds)
                    ▼ clean
                  accept: run hidden checks + independent judge per AC
                    │ fail (≤2) ─► remediate (told which AC failed, never the check code)
                    ▼ all ACs pass
                  deliver: push branch, open draft PR with evidence
                    ▼
                  record metrics (onEnd)
Any cap reached ─► ask Philip: one more round | deliver as draft with open items | abandon
```

- `prepare` is one journaled step. It reads the profile, live provider availability, repo config and
  harness files, resolves role bindings, and composes every brief. Replays reuse this snapshot, so a
  run stays consistent even if config changes mid-run.
- Every agent step uses `agent.try` with numbered attempts (`implement/1`, `implement/2`). A turn
  cancelled by a T3 restart is retried up to the cap. This closes the gap the spike found.
- Gates run in a pool of 2 (`within("factory-gates", {limit: 2})`), the cap Philip settled on in
  studio-next. Whole runs are capped by `concurrency` from the environment config.

Bugfix and refactor reuse this body with a different prelude (ADR-0010):

- **bugfix**: `reproduce` writes a failing regression test. The orchestrator proves it fails on the
  base commit before implementation is allowed to start, and passes after.
- **refactor**: `baseline` records gate results on the base commit. Acceptance is "same behavior":
  the baseline gates and hidden characterization checks must still pass.
- **investigate** and **review** are read-only and end in a report, not a PR.
- **techdebt** runs a read-only survey, asks Philip which items to take, then `invoke`s feature or
  refactor child runs.

## Portability

- Workflows name **roles** (`spec`, `plan`, `implement`, `review`, `accept`). A profile binds roles to
  runtimes in preference order. Example profiles: `work` (Claude + Codex), `personal` (Claude only).
- `prepare` filters candidates by live availability (T3 provider status: installed, ready,
  authenticated) and applies the independence rule (ADR-0003): reviewers and acceptance judges
  prefer a different provider than the implementer. If none is available, they run as a fresh
  session with a different brief, and the evidence records `independence: "session"`.
- New providers or accounts are new T3 provider instances plus a profile entry. No code change.
- No step ever targets a linked environment. There is no cross-environment fallback (ADR-0008).

## Verification model

Completion requires all of these. Each is recorded in the evidence bundle with its source.

1. Deterministic gates from `.factory.json` pass in the run's worktree, run by the orchestrator.
2. An independent review reports no open must-fix finding on the delivered head.
3. Every acceptance criterion has a `pass` verdict from the independent judge, backed by a
   command, test or artifact. Hidden checks written from the spec and plan before implementation
   are part of that evidence.
4. The diff touches no sensitive path (migrations, auth, billing, deploy, CI, secrets) without an
   approval question answered by Philip.

The implementer's own summary is stored but never counted.

## Security and environment boundaries

See `docs/security.md`. Main points:

- One factory install per environment. State, logs, credentials and repos never cross.
- Agents never receive forge tokens. The orchestrator pushes and opens PRs.
- Gate commands run with a scrubbed environment in a `systemd-run` scope with time and memory limits.
- Known limit: agents run as the same Unix user as Philip, so file-based credentials
  (`~/.azure`, `~/.kube`) are readable to a misbehaving agent. Unattended triggers stay off until
  workers run as a dedicated user (roadmap R2). Attended runs carry the same exposure as Philip's
  current T3 threads, no more.
- Changes to the factory's own policies, briefs, profiles and gates go through PRs to this repo.
  `factory install` deploys only a clean, committed tree.

## Observability and evaluation

- Every run writes a `RunRecord` (lead time, questions asked, review rounds, findings by severity,
  gate failures, first-pass success, AC pass rate, bindings used, independence level, outcome,
  PR URL). `factory report` aggregates them.
- Token and cost data come from the runtimes where T3 exposes them; this is a known gap in v1.
- `factory eval` replays a task suite (sandbox tasks and, later, Philip's own merged PRs with their
  tests held out) under different profiles, and compares outcomes. That is how role bindings get
  chosen on evidence instead of preference.
