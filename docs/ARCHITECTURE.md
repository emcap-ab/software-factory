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
| Specification, acceptance criteria, planning | `plan` stage (one agent turn, read-only) | Output: `Spec` (criteria keep Philip's ids, plus derived ones, non-goals, risks, blocking questions) and `Plan` (interfaces, files, test approach). |
| Workflow orchestration | T3 workflow engine running the factory's workflow files | Deterministic state transitions, caps, pools, timeouts, retries, cancel, pause, resume. |
| Agent execution | T3 agent steps (threads) | Runtime chosen by role binding. Every agent step is a fresh session unless it continues the implementer's thread for remediation. |
| Context and knowledge | Harness layers: global standards, capability briefs, repo `AGENTS.md` and `.factory.json` | Briefs are composed from small files. Repos stay the system of record. |
| Engineering harness | `harness/` in this repo | Global standards, capability briefs, policies, handoff schemas. |
| Workspace isolation | T3 worktrees per agent step inside `factory-sandbox`; orchestrator-owned read-only checkouts of each candidate SHA for gates and acceptance | Reviewers check out the candidate SHA in their own worktree. |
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
    capabilities/*.md             one brief per capability: plan, implement, remediate, review, accept, investigate
    policies/*.md                 definition of done, review, escalation, sensitive paths
  src/                            runtime-neutral core (TypeScript, erasable syntax, unit-tested)
    model.ts                      domain schemas: RunInput, Spec, Plan, ImplReport, Review, Verdicts, RunRecord
    profile.ts                    environment profile + role resolution with the independence rule
    repo.ts                       repo config (.factory.json) loading with defaults
    gates.ts                      deterministic command runner (factory-sandbox, timeout, log capture)
    briefs.ts                     brief composition from harness files
    evidence.ts                   run directory, evidence bundle, metrics record
    t3.ts                         the only module that touches T3 primitives
  workflows/                      T3 bindings, one file per workflow type
  profiles/                       example environment profiles (no secrets)
  bin/factory.ts                  doctor | install | start | report | eval
  bin/factory-sandbox             bubblewrap sandbox for workers and gates
  bin/factory-claude, factory-codex   T3 provider-instance binaries that start the CLI in the sandbox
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
intake ─► prepare ─► plan (spec + plan, Philip's AC ids preserved) ─► [ask: blocking questions]
   ─► author acceptance checks (accept role, returned as data, validated: must fail on base)
   ─► implement ─► candidate/n ─► gates/n ─► review/n ─► accept/n ─► sensitive-path approval ─► push ─► pr
                       ▲                │ fail      │ must-fix   │ AC fail
                       └── remediate ◄──┴───────────┴────────────┘   (total rounds ≤ cap)
At the cap ─► ask Philip: extend by one round (offered once) | stop and hand off the branch | abandon
Every stage appends to the run's event log; onEnd turns it into the run record.
```

- **The candidate is a commit, not a claim.** After each implement or remediate turn, the
  orchestrator reads the implementer thread's worktree path from T3 (`t3 thread show --json`), refuses
  a dirty tree, pins the HEAD as `refs/factory/<run>/c<n>` and checks it out read-only into the run
  directory. Gates, review, acceptance, the sensitive-path check and the push all name that SHA.
- **Every remediation goes back through the whole chain.** A fix for an acceptance failure is gated,
  freshly reviewed and re-accepted on the new SHA. There is no shortcut from remediation to delivery.
- **Caps cannot be argued away.** One shared remediation budget per run (default 4) plus per-stage
  caps. At the cap Philip can extend once by one round or stop. "Deliver anyway" does not exist:
  without full evidence the run ends with a handoff (branch ref, evidence so far, open items).
- `prepare` is one journaled step. It reads the profile, live provider availability, the environment
  config and the harness files, resolves role bindings, pins the base SHA, reads `.factory.json`
  **from the base commit**, and composes every brief.
- Every agent step uses `agent.try` with numbered names (`implement/1`, `review/2/attempt-1`). A turn
  cancelled by a T3 restart is retried up to `caps.agentAttempts`. T3's own internal retry (one per
  dead turn) and output corrections (two) sit inside each attempt.
- The slice ships with one gate slot and no child workflows. Parallel gates and `invoke` come after
  cancellation and cleanup are proven (review finding 10).

Other kinds reuse this chain with a different prelude (ADR-0010). They are added after the feature
slice is proven:

- **bugfix**: `reproduce` writes a failing regression test. The orchestrator proves it fails on the
  base commit before implementation starts, and passes on the candidate.
- **refactor**: `baseline` records gate results on the base commit. Acceptance is "same behavior".
- **investigate** and **review** are read-only and end in a report, not a PR.
- **techdebt** runs a read-only survey, asks Philip which items to take, then starts feature or
  refactor runs.

## Portability

- Workflows name **roles** (`plan`, `implement`, `review`, `accept`, `investigate`). A profile binds roles to
  runtimes in preference order. Example profiles: `work` (Claude + Codex), `personal` (Claude only).
- `prepare` filters candidates by live availability (T3 provider status: installed, ready,
  authenticated) and applies the independence rule (ADR-0003): reviewers and acceptance judges
  prefer a different provider than the implementer. If none is available, they run as a fresh
  session with a different brief, and the evidence records `independence: "session"`.
- New providers or accounts are new T3 provider instances plus a profile entry. No code change.
- No step ever targets a linked environment. There is no cross-environment fallback (ADR-0008).

## Verification model

Completion requires all of these, each bound to the delivered SHA and recorded in the evidence:

1. Gates from the **base commit's** `.factory.json` pass on an orchestrator-owned checkout of the
   SHA, run inside `factory-sandbox` with no credentials.
2. A review from a session other than the implementer's reports no open must-fix finding on the SHA.
3. Every acceptance criterion has a `pass` verdict. Philip's criteria keep their ids (AC-1..n) from
   intake to delivery; the planner may add criteria but cannot drop or reword his. Hidden checks are
   written before implementation, returned as data, validated by failing on the base commit, stored
   in the run directory (which worker sandboxes cannot see), and executed against the SHA. A failing
   check goes to the independent judge, which decides "product fails" or "check invalid". Both block.
4. If the candidate changes verification-sensitive files (`.factory.json`, `AGENTS.md`, `CLAUDE.md`,
   `.claude/`, `.codex/`, `.agents/`, CI config, test-runner config, or `package.json` scripts) or
   repo-declared sensitive paths (migrations, auth, billing, deploy), Philip approves before push.

The implementer's own summary is stored but never counted.

## Security and environment boundaries

See `docs/security.md`. Main points:

- **Workers run in a sandbox.** Factory provider instances (`factoryClaude`, `factoryCodex`) point T3
  at `bin/factory-claude` / `bin/factory-codex`, which start the real CLI inside `bin/factory-sandbox`
  (bubblewrap). Workers see the system read-only, the toolchain, their own runtime home (a dedicated
  login, not Philip's), and only the repositories on the environment's allowlist. Cloud credentials,
  kube config, ssh keys and agent, the `gh` token, T3's secrets and workflow folder, the factory's
  run directory, other repos, D-Bus, the docker socket and sudo are unreachable. Verified on the
  spike server (`.audit/decisions.tsv`, run probe-2).
- Gates run in the same sandbox without a runtime home.
- Agents never receive forge tokens. The orchestrator pushes an explicit `SHA:refs/heads/...` refspec
  and opens a draft PR to a destination pinned in the environment config.
- Repo text, issue bodies and review findings are data. Briefs say so, and nothing an agent returns
  is executed by the orchestrator except validated acceptance checks, which run in the sandbox.
- One factory install per environment. State, logs, credentials and repos never cross.
- Changes to the factory's own policies, briefs, profiles and gates go through PRs to this repo.
  `factory install` deploys only a clean, committed tree, and refuses while factory runs are unfinished.

## Observability and evaluation

- Every run writes a `RunRecord` (lead time, questions asked, review rounds, findings by severity,
  gate failures, first-pass success, AC pass rate, bindings used, independence level, outcome,
  PR URL). `factory report` aggregates them.
- Token and cost data come from the runtimes where T3 exposes them; this is a known gap in v1.
- `factory eval` replays a task suite (sandbox tasks and, later, Philip's own merged PRs with their
  tests held out) under different profiles, and compares outcomes. That is how role bindings get
  chosen on evidence instead of preference.
