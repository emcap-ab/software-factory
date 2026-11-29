# Software factory reference implementations and practices

Research date: 2026-11-29. Scope: StrongDM Software Factory, OpenAI Symphony, harness engineering,
spec-driven development, the "dark factory" term, and autonomous verification and evals.

Evidence labels used throughout:

- **verified (how)**: read in source code or spec text cloned on 2026-11-29, or checked with `gh api`.
- **documented (URL)**: stated by a primary source (official post, docs). Not checked against code.
- **inferred**: my reading, not stated by any source.

Repos cloned into the scratchpad for reading: `strongdm/attractor`, `strongdm/attractorbench`,
`strongdm/agate`, `strongdm/cxdb`, `openai/symphony`, `github/spec-kit`, `bmad-code-org/BMAD-METHOD`,
`harbor-framework/harbor`, `SWE-bench/SWE-bench`.

## Summary (the 10 lines that matter for the architecture)

1. StrongDM's independent verification (holdout scenarios, LLM-judged "satisfaction", Digital Twin Universe) exists only as prose. None of their published repos implements it. Attractor's spec has no scenario, holdout or satisfaction concept. Its "validate" step is just another node in the implementer's own pipeline. (verified, grep over all three Attractor specs)
2. The idea worth taking from StrongDM is information asymmetry: acceptance checks the implementer cannot see or edit, run after it finishes. Harbor and SWE-bench implement that mechanically. Harbor uploads `tests/` only in the verifier phase and can run the verifier in a separate sandbox. (verified, `harbor/src/harbor/verifier/verifier.py`, `verifier_mode.py`)
3. Symphony's SPEC.md no longer names Linear. Its reference implementation ships adapters for Linear, GitHub Issues, GitLab, Jira and Asana. It still hard-codes the Codex app-server protocol (SPEC section 10), which breaks the brief's "no mandatory Codex" rule if adopted as written. (verified)
4. Symphony's adoptable core is small and solid. It has one orchestrator that owns all state, claim states (Unclaimed, Claimed, Running, RetryQueued, Released), reconciliation before every dispatch, stall timeouts, `min(10s*2^(n-1), 5m)` failure backoff, a 1s continuation re-check, workspace path invariants, lifecycle hooks, and restart recovery from tracker plus filesystem with no DB. (verified, SPEC sections 7 and 8, `orchestrator.ex`)
5. Symphony does no verification itself. Every quality gate lives in the `WORKFLOW.md` prompt: workpad comment, acceptance criteria checklist, PR feedback sweep, and a "Human Review" handoff state. The agent grades itself, and humans gate the merge. (verified, `elixir/WORKFLOW.md`)
6. Harness engineering converges on a few mechanical practices. AGENTS.md is a ~100-line map, not a manual. `docs/` is the system of record, with exec plans checked in. Custom linters and structural tests have error messages that carry remediation. Recurring cleanup agents run against drift. (documented, OpenAI Feb 2026)
7. Anthropic's strongest finding for us is that a separate, skeptical evaluator agent with per-criterion hard thresholds and few-shot calibration works. Self-evaluation does not: generators "confidently praise" their own work. (documented, Anthropic Mar 2026)
8. Spec formats converge on three artifacts: requirements/spec, design/plan, tasks. Acceptance criteria use either Given/When/Then (spec-kit, BMAD) or EARS "WHEN ... THE SYSTEM SHALL ..." (Kiro). Only Kiro turns criteria into executable checks automatically, as property-based tests, IDE only. spec-kit's tasks template marks tests "OPTIONAL". (verified for spec-kit and BMAD, documented for Kiro)
9. "Dark factory" for software comes from Dan Shapiro's Level 5 (Jan 23 2026), modeled on NHTSA driving levels and the FANUC lights-out factory. Practitioners such as Addy Osmani argue for "lit" factories where wrong calls are expensive. Verification capacity, not generation, bounds autonomy.
10. A private eval set built from your own merged PRs is cheap and principled. Base commit is the PR parent. The gold patch is the non-test diff. The holdout check is the PR's test diff (SWE-bench's `extract_patches`). FAIL_TO_PASS and PASS_TO_PASS come from running both. Package each as a Harbor task. Start with 20 to 50 tasks.

---

## 1. StrongDM Software Factory

### What they publish

| Artifact | What it is | Status |
|---|---|---|
| factory.strongdm.ai | Essay site: story, principles, techniques, products | documented |
| `strongdm/attractor` | 3 NLSpecs (5,749 lines), no code. README says to tell a coding agent "Implement Attractor as described by ..." | verified, last content commit `fb57a55` 2026-03-17 |
| `strongdm/attractorbench` | Harbor-based benchmark scoring how well agents implement the Attractor specs | verified, last commit 2026-02-25, README says scores "not valid for ranking" yet |
| `strongdm/agate` | Go CLI: GOAL.md, interview, design, sprint plan, implement/review loop | verified, last commit 2026-02-23 |
| `strongdm/cxdb` | Rust/Go/TS "AI context store" (turn DAG, blob dedup) | verified, repo exists, not read in depth |

StrongDM was acquired by Delinea. The deal was announced in January and completed in March 2026 (documented, https://delinea.com/news/delinea-acquires-strongdm-to-secure-ai-with-continuous-authorization). The strongdm.com blog post now 301-redirects to a Delinea copy with fewer details (verified with WebFetch). Treat the factory as a frozen reference, not a maintained product (inferred).

### Claims (documented, https://factory.strongdm.ai/, Justin McCarthy, 2026-02-06)

- Definition: "non-interactive development where specs + scenarios drive agents that write code, run harnesses, and converge without human review."
- Rules: "Code must not be written by humans." "Code must not be reviewed by humans."
- Guideline: "If you haven't spent at least $1,000 on tokens today per human engineer, your software factory has room for improvement."
- Why tests were not enough: agents wrote `return true` to pass narrow tests. Tests are "too rigid" and "can be reward-hacked".
- **Scenario**: an end-to-end user story, "often stored outside the codebase (like a holdout set)", "validated flexibly by an LLM".
- **Satisfaction**: "of all the observed trajectories through all the scenarios, what fraction of them likely satisfy the user?"
- **Digital Twin Universe (DTU)**: "behavioral clones of the third-party services our software depends on" (Okta, Jira, Slack, Google Docs/Drive/Sheets). The pitch is thousands of scenarios per hour without rate limits or API cost. Method per Simon Willison: feed public API docs to an agent, which builds a self-contained Go binary plus a simple UI, with popular public SDK client libraries as compatibility targets (documented, https://simonwillison.net/2026/Feb/7/software-factory/).
- Principles page: "Seed → Validation harness → Feedback loop. Tokens are the fuel." Also: "The loop runs until the holdout scenarios pass (and stay passing)." (documented, https://factory.strongdm.ai/principles)
- Techniques: DTU, Gene Transfusion, The Filesystem (files as agent memory), Shift Work (interactive vs fully specified work), Semport, Pyramid Summaries. Code is treated "like an opaque ML model snapshot, judged only by externally observable behavior." (documented, https://factory.strongdm.ai/techniques)

### What the source actually contains

**Attractor is a DOT-graph pipeline runner, not a verification system** (verified, `attractor-spec.md`):

- A pipeline is a Graphviz `digraph`. Node shapes map to handlers: `codergen` (LLM task), `wait.human`, conditional, parallel, fan-in, tool, and manager loop (sections 2 and 4).
- Run lifecycle: `PARSE -> TRANSFORM -> VALIDATE -> INITIALIZE -> EXECUTE -> FINALIZE`. Checkpoint after every node and resume from the last checkpoint (sections 1.3, 3.1, 5.3).
- **Goal gates** (section 3.4): nodes with `goal_gate=true` must end SUCCESS or PARTIAL_SUCCESS before the exit node may be taken. Otherwise the engine jumps to `retry_target`, then to fallback, then fails.
- **Edge selection is deterministic code, not LLM judgment** (section 3.3): condition expression, then `preferred_label` from the node's outcome, then `suggested_next_ids`, then weight, then lexical order. The products page says edges are "written in natural language and evaluated by the LLM." The spec contradicts that: the LLM influences routing only through the `status.json` it writes. (verified)
- **Status file contract** (Appendix C): each stage writes `status.json` with `outcome` (`success|retry|fail|partial_success`), `preferred_label`, `suggested_next_ids`, `context_updates`, `notes`. With `auto_status=true` and no file written, the engine **synthesizes success** ("auto-status: handler completed without writing status"). That is the opposite of independent verification. (verified)
- **Context fidelity** (section 5.4): per edge or node, choose `full` (reuse thread), `truncate`, `compact` (default), or `summary:low|medium|high` (~600/1500/3000 tokens). This is a useful knob for fresh-context reviewers. (verified)
- Retry policy with presets and an error taxonomy: retryable, terminal, pipeline (section 3.6, Appendix D). Graph lint rules with severities, where an ERROR refuses execution (section 7). (verified)
- Manager loop handler: a supervisor that observes, guards and steers a child pipeline (section 4.11). (verified)
- `grep -i 'holdout|satisf|scenario|twin'` over all three specs finds only "goal gate unsatisfied" and parallel join semantics. **No scenario store, no holdout isolation, no satisfaction scoring, no DTU.** (verified)

**AttractorBench's tests are visible to the agent** (verified, `src/attractorbench/adapter.py` lines 85-110). The generated instruction tells the agent to run `python3 /tests/conformance/run_conformance.py` repeatedly as "the main feedback loop". Scoring weights: 5% build, 5% self-test, 30% each for three conformance tiers. A mock LLM server makes the verifier deterministic. StrongDM's own benchmark therefore uses visible conformance tests, not holdouts.

**Agate** (verified, README): `agate auto` runs interview (exit 255 for human answers), design, sprint plan, then implement/review per task, then an assessment of whether GOAL.md is met, then the next sprint. Exit codes: 0 done, 1 more work, 2 error, 255 needs a human. It runs under Claude, Codex or Haiku through `internal/agent/{claude,codex,haiku}.go`. The exit-code contract is a clean, portable way to make a loop resumable and human-pausable.

**Community Attractor implementations** (documented, https://factory.strongdm.ai/products/attractor): 18 listed. Two claim holdout scenarios: `amolstrongdm/attractor` (9 stars) and `point-labs-dev/arc` (7 stars). Their `scenarios/` directories sit inside the project tree, so "the agent can't see them" holds only if the harness enforces it (verified from README via `gh api`). Low signal.

### Verification independent of the implementing agent: what StrongDM actually does

- **Claimed**: scenarios are stored outside the repo the coding agent works in. An LLM judges each trajectory against the scenario, and satisfaction is aggregated across many runs against DTU clones. Feedback loops until holdouts pass and keep passing.
- **Not published**: which model judges, the rubric, sampling counts, aggregation, how judge accuracy was measured, and how the scenario store is access-controlled. Simon Willison's write-up and the Delinea post add nothing concrete. (documented gap)
- **Verified in code**: nothing. The published orchestration spec lets a pipeline author build a separate validate node with `goal_gate=true`. The isolation, though, would have to come from the author's own handler and storage.

### Adoptable from StrongDM

- Holdout acceptance checks as a principle (implement with Harbor-style phase separation, see section 6).
- Goal gates: an exit cannot be taken until named verification stages succeeded, and failure routes to a named retry target.
- A per-stage `status.json` outcome contract, minus `auto_status` success synthesis.
- Context fidelity per stage: reviewers start fresh, implementers may continue a thread.
- Agate's exit-code protocol (0/1/2/255) for resumable, human-pausable loops.
- The DTU idea, scaled down: recorded fakes or contract-tested stubs for the one or two external APIs a project really depends on.

---

## 2. OpenAI Symphony

Repo `openai/symphony`: SPEC.md (2,312 lines, "Draft v1 (language-agnostic)"), plus an Elixir reference implementation (`elixir/lib`, 13,070 lines). Last commit `be10a1b` 2026-09-15, 28,207 stars (verified, `gh api`). Launch post on 2026-04-27 by Alex Kotliarskyi, Victor Zhu and Zach Brock (documented, https://openai.com/index/open-source-codex-orchestration-symphony/). OpenAI: "we don't plan to maintain Symphony as a standalone product." README: "low-key engineering preview for testing in trusted environments" (verified).

### Model (verified, SPEC.md)

- **Intake**: a tracker adapter fetches issues in `active_states`, by IDs for reconciliation, and in `terminal_states` for cleanup (section 11.1). The orchestrator is a "scheduler/runner and tracker reader". Ticket writes are done by the agent through adapter tools that Symphony executes host-side with the tracker credential. The child process never gets the token (sections 1, 10.5, 11.5).
- **Repo contract**: `WORKFLOW.md` holds YAML front matter (`tracker`, `polling`, `workspace`, `hooks`, `agent`, `codex`) plus a strict Liquid prompt template where unknown variables fail (section 5). It is hot-reloaded, and a reload applies only to future sessions (section 6.2).
- **Workspaces**: `<root>/<sanitized key>`, reused across attempts for the same issue and not deleted on success. Three safety invariants (section 9.5): agent `cwd == workspace_path`; the path must stay under root; the key matches `[A-Za-z0-9._-]` with a 64-bit hash suffix when sanitization changed it. Hooks: `after_create` (fatal), `before_run` (fatal to the attempt), `after_run` and `before_remove` (logged, ignored), with a 60s default timeout.
- **Run attempt phases** (section 7.2): PreparingWorkspace, BuildingPrompt, LaunchingAgentProcess, InitializingSession, StreamingTurn, Finishing, then a terminal phase of Succeeded, Failed, TimedOut, Stalled or CanceledByReconciliation. Distinct terminal reasons drive retry and logs.
- **Claim state machine** (section 7.1): Unclaimed, Claimed, Running, RetryQueued, Released. "The orchestrator is the only component that mutates scheduling state."
- **Turns**: after each turn the worker re-checks tracker state. While the issue is active it continues on the same thread with continuation guidance only, up to `max_turns` (default 20).
- **Retries** (section 8.4): continuation re-check 1,000 ms after a clean exit. Failures use `min(10000 * 2^(attempt-1), max_retry_backoff_ms=300000)`. The Elixir code matches: `@continuation_retry_delay_ms 1_000`, `@failure_retry_base_ms 10_000` (verified, `orchestrator.ex` lines 13-14, 1232-1242).
- **Reconciliation every tick, before dispatch** (section 8.5): (A) stall detection kills a worker after `stall_timeout_ms` (default 5m) without agent events and queues a retry; (B) refreshes tracker state: terminal stops the worker and cleans the workspace, inactive or unroutable stops without cleanup, and a failed refresh keeps workers running. Elixir `maybe_dispatch/1` calls `reconcile_running_issues |> reconcile_blocked_issues` before fetching candidates (verified). The implementation adds a `blocked` map that the spec's state list lacks (verified, superset allowed by `elixir/AGENTS.md`).
- **Dispatch order**: priority 1 to 4, then oldest `created_at`, then identifier. Global and per-state concurrency caps (default 10 global).
- **Restart**: no DB. Recovery is "tracker-driven and filesystem-driven". Startup removes workspaces of terminal issues (sections 7.4, 8.6).
- **Observability**: structured logs with issue and session context. Optional JSON snapshot API and dashboard. Token accounting prefers absolute thread totals and diffs them against the last reported totals to avoid double counting (section 13.5). The Elixir impl has a Phoenix LiveView dashboard and `/api/v1/*` (verified, `symphony_elixir_web/`).
- **Approval posture**: implementation-defined, but runs "MUST NOT stall indefinitely" on approval or user-input requests. The example high-trust policy auto-approves commands and file changes and fails user-input turns (section 10.5). The reference WORKFLOW.md uses `approval_policy: never`, `workspace-write`, network on (verified).
- **Conformance**: SPEC section 17 is a test matrix and section 18 a definition-of-done checklist. That makes the spec itself agent-implementable, the same pattern as Attractor's NLSpecs (verified).

### Verification in Symphony

There is none in the orchestrator (verified: no verify step in SPEC section 16 algorithms). The reference `WORKFLOW.md` prompt carries all of it:

- One persistent `## Codex Workpad` tracker comment with Plan, Acceptance Criteria, Validation, Notes and Confusions sections, plus an env stamp `<host>:<path>@<sha>`.
- "Reproduce first" and record the signal before any code change. Ticket `Validation`/`Test Plan` sections are copied in as mandatory checkboxes.
- A PR feedback sweep across top-level comments, inline comments and review states. Each comment is blocking until fixed or answered with justified pushback.
- A completion bar before moving to `Human Review`: checklist complete, checks green, sweep empty, PR linked, `symphony` label.
- `Rework` is a full reset: close the PR, delete the workpad, start a fresh branch from `origin/main`.
- Merge happens only after a human moves the ticket to `Merging`, then the `land` skill runs.

The launch post adds proof-of-work videos and "review packets" for non-engineers. It also claims "landed PRs increase by 500% in the first three weeks" on some teams (documented, self-reported, no baseline). It admits "we lost the ability to constantly nudge them mid-flight" and that treating agents as rigid state-machine nodes "doesn't work well".

### Adoptable vs tied to Linear/Codex

| Adoptable as-is (inferred fit for us) | Tied to vendor or not worth copying |
|---|---|
| Claim states and the single-writer orchestrator | Codex app-server protocol as the agent interface (SPEC section 10 defers to Codex schemas) |
| Reconcile-before-dispatch, stall timeout, backoff formula | `codex.*` config block, token event shapes |
| Workspace invariants and 4 lifecycle hooks | Liquid templating (any strict template engine works) |
| WORKFLOW.md in repo: policy versioned with code | Linear-specific workpad-comment mechanics (map to a GitHub issue comment or a file) |
| Host-side tracker tools, no token in the child | The Elixir/OTP runtime itself |
| Workpad pattern and Human Review handoff state | Poll-only intake (webhooks would cut latency; the spec skips them for simplicity) |
| Conformance matrix in the spec | |

Linear is no longer a hard tie. SPEC.md has zero mentions of Linear, GitHub, Jira, Asana or GitLab (verified, grep). The Elixir impl ships all five adapters (verified, `lib/symphony_elixir/{linear,github,gitlab,jira,asana}/`). Codex remains the hard tie. To satisfy the brief, the "agent runner" boundary must become a runtime-neutral interface: start session in cwd, send turn, stream events, report usage, stop. Claude Code and Codex then sit behind adapters (inferred).

---

## 3. Harness engineering

### OpenAI (documented, https://openai.com/index/harness-engineering/, Ryan Lopopolo, 2026-02-11)

Context: "0 lines of manually-written code". Five months, about 1M lines, about 1,500 merged PRs, 3.5 PRs per engineer per day, three engineers growing to seven. Self-reported. The authors warn it "should not be assumed to generalize without similar investment".

Concrete practices:

- **AGENTS.md as map**: "roughly 100 lines", a table of contents into `docs/`. A single big file fails through context crowding, rot, and no mechanical verification.
- **docs/ as system of record**: `design-docs/` (index, verification status, `core-beliefs.md`), `exec-plans/{active,completed}/` plus `tech-debt-tracker.md`, `generated/db-schema.md`, `product-specs/`, `references/*-llms.txt`, and top-level `ARCHITECTURE.md`, `QUALITY_SCORE.md`, `RELIABILITY.md`, `SECURITY.md` and others. Anything not in the repo "doesn't exist" for the agent.
- **Docs are linted**: CI checks that docs are current, cross-linked and structured. A recurring "doc-gardening" agent opens fix-up PRs.
- **Mechanical architecture**: fixed layers per domain (Types → Config → Repo → Service → Runtime → UI), dependencies only forward, cross-cutting concerns through one Providers interface. Enforced by custom linters and structural tests, which also cover file size, naming and structured logging. **Lint errors "inject remediation instructions into agent context."**
- **Agent legibility**: per-worktree app instances, Chrome DevTools Protocol for DOM snapshots and screenshots, and an ephemeral per-worktree logs/metrics/traces stack queried with LogQL/PromQL. This enables performance prompts such as "service startup completes in under 800ms".
- **Agent-to-agent review loop** until reviewers are satisfied. Human review is optional.
- **Merge philosophy**: minimal blocking gates, flakes handled by re-runs, agents often squash-merge their own PRs.
- **Garbage collection**: drift comes from Codex copying existing patterns. Manual Friday cleanup (20% of the week) did not scale. "Golden principles" are encoded mechanically, and recurring tasks open small refactor PRs, most reviewable "in under a minute".

### Anthropic

**Effective harnesses for long-running agents** (documented, https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents, Justin Young, 2025-11-26):

- An initializer session writes `init.sh`, `claude-progress.txt`, an initial commit, and a JSON feature list (200+ items, all `passes: false`) with fields `category`, `description`, `steps`, `passes`.
- Coding sessions may change only `passes`. "It is unacceptable to remove or edit tests". JSON was chosen because models overwrite it less than Markdown.
- One feature per session. Each session starts by reading git log and the progress file, running `init.sh`, and smoke-testing before new work.
- Unit tests and curl checks led to premature "done". Browser automation (Puppeteer MCP) "as a human user would" fixed it.
- Open question stated by the authors: would specialized QA or cleanup agents do better?

**Harness design for long-running apps** (documented, https://www.anthropic.com/engineering/harness-design-long-running-apps, Prithvi Rajasekaran, 2026-03-24) answers that question:

- Planner, generator and evaluator agents communicate through files. "Separating the agent doing the work from the agent judging it proves to be a strong lever."
- Out of the box Claude "is a poor QA agent": it finds issues, then talks itself into approving. "Tuning a standalone evaluator to be skeptical turns out to be far more tractable" than making a generator self-critical.
- Rubric: four criteria, each with a **hard threshold** ("if any one fell below it, the sprint failed"). Calibrated with "few-shot examples with detailed score breakdowns". The evaluator drives the app with Playwright MCP before scoring.
- **Sprint contracts**: before building, the generator proposes what it will build and how success is verified. The evaluator negotiates until both agree. This is the spec-to-test bridge.
- Cost data: solo run 20 min for $9, with the core feature broken. Full harness 6 h for $200. A later DAW run took 3 h 50 min for $124.70, with QA rounds costing about $3 each.
- As models improved they removed sprints, per-sprint evaluation and context resets, but kept the planner and the evaluator. "Every component in a harness encodes an assumption about what the model can't do on its own."

**Effective context engineering** (documented, https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents, 2025-09-29): aim for the smallest high-signal token set; just-in-time retrieval through file paths and grep; compaction; structured notes (NOTES.md, todo lists); subagents that spend tens of thousands of tokens but return 1,000 to 2,000-token summaries; "do the simplest thing that works".

### Böckeler / martinfowler.com (documented, https://martinfowler.com/articles/exploring-gen-ai/harness-engineering.html, 2026-04-02)

- **Guides** (feedforward: steer before acting) vs **sensors** (feedback: observe after acting, with output written for LLMs). Both are needed.
- **Computational** controls (tests, linters, types, structural analysis) vs **inferential** ones (LLM review and judges: slower, costlier, non-deterministic).
- "Keep quality left": cheap checks pre-commit, expensive ones (mutation testing, broad review) in the pipeline, and drift sensors outside the change lifecycle.
- Three regulation categories: maintainability (easiest today), architecture fitness, behaviour. **Behaviour is the weakest**: relying on AI-generated tests "puts a lot of faith" in them, "not good enough yet". Mutation testing is named as an underused sensor of test quality.
- "Harnessability": strong types, clear module boundaries and opinionated frameworks make a codebase easier to harness.
- Her critique of OpenAI's post: it covered internal quality but said little about whether the software does what it should.

---

## 4. Spec-driven development

Böckeler's taxonomy (documented, https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html, 2025-10-15): **spec-first** (spec guides one task), **spec-anchored** (spec kept and evolved with the feature), **spec-as-source** (humans edit only specs). Her critiques: one workflow for all sizes (Kiro turned a small bug into 4 stories and 16 criteria); "I'd rather review code than all these markdown files"; agents ignore or over-apply specs; and a risk of "Inflexibility and non-determinism" like model-driven development.

| Tool | Artifacts | Acceptance encoding | Execution of criteria | Evidence |
|---|---|---|---|---|
| GitHub spec-kit 1.4.6.dev0 | `constitution.md`; per feature `spec.md`, `plan.md`, `tasks.md`, plus `research.md`, `data-model.md`, `contracts/`, checklists | User stories P1..Pn, each with an "Independent Test" and **Given/When/Then** acceptance scenarios; `FR-###` requirements with `[NEEDS CLARIFICATION]` markers; `SC-###` measurable success criteria | None automatic. The tasks template says "Tests are OPTIONAL - only include them if explicitly requested". `/analyze` checks cross-artifact consistency. `/converge` appends unbuilt work as tasks. `workflows/speckit/workflow.yml` adds approve/reject gates between specify, plan, tasks and implement | verified, `templates/*.md`, `templates/commands/*.md`, `workflows/` |
| AWS Kiro | `requirements.md` (or `bugfix.md`), `design.md`, `tasks.md`; steering files `product.md`, `tech.md`, `structure.md` | **EARS**: "WHEN [condition/event] THE SYSTEM SHALL [expected behavior]" | Optional "Correctness": derives universal properties from EARS requirements and runs property-based tests with shrinking. Each property links back to its requirement and task. IDE only. Tasks run in dependency waves | documented, https://kiro.dev/docs/specs/, `/feature-specs/`, `/correctness/` |
| Tessl | Per-file `.spec.md` with `@generate`/`@test` tags and an API section; generated code marked "GENERATED FROM SPEC - DO NOT EDIT" | Capabilities linked to tests | Framework was closed beta. The company repositioned around a skills/spec registry in early 2026 | documented by Böckeler; product status from secondary sources, low confidence |
| BMAD Method v7 | `tickets.toml` (1 to 2 outcome sentences plus `verify`, `covers`); `story-<slug>.md` with `E0X-FR-xx` requirements; ephemeral `story-*-plan.md` | **Given/When/Then** functional and measurement ACs, "each is a check the implementer can prove it met without pointing at code" | `bmad-build-auto` runs plan, code, review, verify with no human. `bmad-code-review` runs independent lenses in parallel (`edge-case-hunter`, `verification-gap`, a blind reviewer). Without subagents it asks the user to run the lens prompts in a separate session, "ideally a different LLM" | verified, `skills/method/*` |

Observations:

- Given/When/Then and EARS are both one-line-per-behavior formats. EARS fits "system shall" requirements and maps more directly to properties. Given/When/Then maps to scenario and E2E tests (inferred).
- Only Kiro closes the loop from criterion to executable check, and only in its IDE. Everything else leaves verification to the implementing agent or to tests that agent writes (verified for spec-kit and BMAD templates).
- BMAD's `verification-gap` lens is a strong reusable reviewer prompt. It files only gaps where it can "name a specific regression that test would catch", across four gap shapes: regression, missing adoption, broken verification, stale verification (verified, `review-prompts/verification-gap.md`).

---

## 5. "Dark software factory": origin and meaning

- **Dan Shapiro, "The Five Levels: from Spicy Autocomplete to the Dark Factory"**, 2026-01-23 (documented, https://www.danshapiro.com/blog/2026/01/the-five-levels-from-spicy-autocomplete-to-the-software-factory/). Six levels numbered 0 to 5, modeled on NHTSA's 2013 driving-automation levels:
  - L0 manual ("not a character hits the disk without your approval").
  - L1 discrete tasks handed off.
  - L2 pair programming (he says about 90% of "AI-native" developers are here).
  - L3 human-in-the-loop manager, "your life is diffs" (most people top out here).
  - L4 spec-driven: write specs, leave for 12 hours, "check to see if the tests pass".
  - L5 dark factory: "a black box that turns specs into software", named after the FANUC lights-out robot factory, "a place where humans are neither needed nor welcome".
- StrongDM's 2026-02-06 essay cites Shapiro and supplies the concrete rules: no human-written code, no human review (documented).
- "Software factory" itself dates to Bob Bemer's 1968 paper (documented via O'Reilly, secondary). I found no evidence of an earlier software use of "dark factory" than Shapiro's post, so attribution is unconfirmed.
- **Practitioner reading** (documented, https://addyosmani.com/blog/software-factories/, 2026-07-20): dark means "code ships that no human has read, verified only by other machines". The "lit" alternative keeps humans "wherever a wrong call is expensive". "Verification, not generation, is the real constraint". Autonomy should not exceed what you can cheaply verify. A loop earns full automation when its check is "cheap, fast, and hard to fake". He warns of comprehension debt and failure that is "quiet and late". Auth, billing and public API changes stay lit.

For this factory (inferred): the target is Shapiro L4 with L5 lanes for narrow task classes that have hard-to-fake checks (dependency bumps, lint fixes, doc gardening). The PR is the human gate by default, consistent with "minimal human operation" rather than none.

---

## 6. Autonomous verification and evals for coding agents

### Holdout checks: mechanics that exist in code

- **SWE-bench** (verified, `swebench/collect/utils.py:328 extract_patches`): a task is a merged PR. The PR diff splits into the gold patch (non-test files) and the test patch (paths containing `test`, `tests`, `e2e`, `testing`). `FAIL_TO_PASS` and `PASS_TO_PASS` are recorded per instance (`swebench/types.py`). The agent sees the problem statement and the base commit. The test patch is applied only at evaluation, so it is a holdout by construction.
- **Harbor 0.27.0** (verified, `harbor-framework/harbor`): a task is `instruction.md`, `task.toml`, `environment/Dockerfile`, `tests/test.sh` (writes `/logs/verifier/reward.txt` or `reward.json`), and optional `solution/` for an oracle run. In `verifier.py` the tests are uploaded in `verify()`, after the agent phase, and stale reward files are deleted first. `verifier_mode.py` supports a SEPARATE verifier environment; the runtime default is SHARED unless the task config sets it. The Harbor team's 2026-10-28 note "Cracking down on reward hacking" lists separate verifier sandboxes as the `harbor init` default, `/logs/verifier` not mounted into the agent, sanitized artifacts (symlinks and FIFOs dropped), non-root agent, network allowlists, multiple reference solutions, and `harbor lint` and `harbor check` (rubric review of a task) (verified, `docs-mintlify/news/reward-hacking.mdx`). It names three hack types: tampering, cheating, loopholes. Harbor already drives Claude Code, Codex CLI, OpenCode, Kiro CLI, Gemini CLI and many more (verified, `src/harbor/agents/installed/`).
- **Rewardkit** (verified, `docs-mintlify/tutorials/create-a-verifier-with-rewardkit.mdx`): verifier dimensions (for example `structure/`, `correctness/`), each with weighted criteria in `reward.toml`, combined into a main reward, with an optional LLM judge.

### LLM-as-judge with rubrics

Anthropic "Demystifying evals for AI agents" (documented, https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents, 2026-01-09):

- Prefer code graders, use model graders where needed, and human graders sparingly. "Deterministic graders are natural for coding agents."
- Model graders: calibrate against humans, give the judge an "Unknown" escape, and use **one isolated judge per dimension**.
- "Grade what the agent produced, not the path it took." Give partial credit on multi-part tasks.
- A good task is one where "two domain experts would independently reach the same pass/fail verdict". Ship a reference solution. A 0% pass rate usually means a broken task.
- Isolate trials: one agent gained an edge by reading git history from earlier trials.
- pass@k (at least one of k succeeds) vs pass^k (all k succeed): 75% per trial gives about 42% pass^3.
- Capability evals start low and "graduate" into regression evals that stay near 100%. Read transcripts.

Combined with the Anthropic evaluator findings in section 3: skeptical prompt, few-shot calibrated scores, hard per-criterion thresholds, and the evaluator exercising the running app.

### Mutation testing

Meta ACH (documented, https://arxiv.org/abs/2501.12862, FSE Companion 2025): an LLM generates realistic mutants for a concern, then tests that kill them. On 10,795 Kotlin classes it produced 571 hardening tests, 73% accepted by engineers. 49% of those tests would have been discarded under a line-coverage criterion. A follow-up adds an LLM equivalent-mutant detector (documented, https://engineering.fb.com/2025/09/30/security/llms-are-the-key-to-mutation-testing-and-better-compliance/). For us, mutation score on changed lines is a computational sensor of whether agent-written tests can fail. It belongs in the slow lane, per Böckeler's "keep quality left" (inferred).

### Building a private eval set from your own merged PRs (inferred recipe from the SWE-bench and Harbor sources above)

1. List merged PRs (`gh pr list --state merged --json number,mergeCommit,baseRefOid,files,body,title`). Keep PRs that touch both source and test files and have a linked issue or a clear description.
2. For each PR: base commit is the first parent of the merge, the problem statement is the issue or PR description with test details removed, the gold patch is the non-test diff, and the hidden tests are the test diff.
3. Build the environment once per repo at base (Dockerfile). Run tests at base plus the test patch: the failing set is the FAIL_TO_PASS candidates. Run at base plus both patches: the passing set gives PASS_TO_PASS. Drop the PR if FAIL_TO_PASS is empty or the gold run fails.
4. Emit one Harbor task per PR. `instruction.md` is the problem statement. `solution/solve.sh` applies the gold patch (the oracle). `tests/test.sh` applies the test patch, runs FAIL_TO_PASS and PASS_TO_PASS, and writes the reward. Use a separate verifier mode.
5. Run the oracle; every task must score 1.0. Run the factory k times per task and report pass@1 and pass^k. Read failing transcripts before trusting the number.
6. Keep 20 to 50 tasks, weighted toward the factory's real failure classes. Add each new escaped defect as a task. Version the set and compare only within a version (as AttractorBench does).

Contamination caveat (inferred): public-repo PRs may be in model training data. PRs merged after a model's cutoff, or from private repos, are cleaner.

---

## Verified from source vs claimed in marketing

| Claim | Status |
|---|---|
| StrongDM validates against holdout scenarios with an LLM-judged satisfaction metric | Claimed only. Not in any published repo (verified absence) |
| StrongDM DTU clones of Okta, Slack and others | Claimed, with a screenshot via Willison. No code published |
| Attractor edges are LLM-evaluated natural language | Contradicted by the spec: deterministic selection over conditions, labels and weights (verified) |
| Attractor is "deterministic given the same inputs" | True only for graph traversal. Node outputs are LLM calls (verified, inferred) |
| AttractorBench tests spec-following with hidden checks | No. Conformance tests are run by the agent during the task (verified) |
| Symphony supports only Linear | Out of date. SPEC is tracker-neutral and the impl has 5 adapters (verified) |
| Symphony is agent-agnostic | No. SPEC section 10 binds to the Codex app-server protocol (verified) |
| Symphony +500% landed PRs | Self-reported, no baseline (documented) |
| OpenAI harness: 1M LOC, 1,500 PRs, 0 hand-written lines | Self-reported, no repo (documented) |
| Separate evaluator beats self-evaluation | Anthropic qualitative plus cost data, single author's experiments (documented) |
| spec-kit gives verified implementations | No automatic verification. Tests optional in the template (verified) |
| Kiro property-based tests from EARS | Documented. Not tested here, IDE only |
| Harbor isolates tests from the agent | Verified in code: upload at verify time, separate mode available, reward reset |

---

## Ranked practices for a single-developer factory

Ranked by verification value per unit of build effort, given the brief (T3 primary, Claude plus Codex on Work, Claude-only on Personal).

1. **Holdout acceptance checks plus a separate verifier phase.** Write acceptance tests or scenario scripts from the spec before implementation. Store them outside the implementer's workspace (a sibling directory or branch the implementer session cannot read). Apply them only after the implementer finishes, in a fresh session or sandbox. Sources: SWE-bench test-patch split, Harbor verify-time upload, StrongDM's principle.
2. **A skeptical independent reviewer and judge.** Fresh context, a different provider when available, and the same provider in a separate session otherwise (the brief's rule). Use one judge per rubric dimension, hard thresholds, an "Unknown" escape, and few-shot calibration from your own PRs. The judge must run the app or tests, not only read the diff. Sources: Anthropic harness design and evals posts, BMAD lenses.
3. **An explicit stage outcome contract with no default success.** Each stage writes an `outcome` plus evidence (commands run, exit codes, artifact paths). A missing outcome means FAIL. Goal gates block "done" until the named verification stages pass. Sources: Attractor Appendix C and section 3.4, with `auto_status` removed.
4. **Computational gates first, with remediation in the error text.** Typecheck, lint, tests, and structural tests for layer rules; all cheap and pre-PR. Source: OpenAI harness, Böckeler's "keep quality left".
5. **Symphony orchestration semantics on whatever engine runs workflows** (T3 workflows if verified, else a small daemon). Single-writer state, claim states, reconcile before dispatch, stall timeout, capped exponential backoff, per-task workspace invariants and hooks, restart recovery from tracker plus filesystem. Put the agent runner behind a runtime-neutral adapter.
6. **WORKFLOW.md-style repo contract and one workpad per task.** Policy and prompt are versioned in the repo. A single progress artifact holds plan, acceptance criteria, validation evidence and confusions. The Human Review handoff state is the PR. Sources: Symphony, Anthropic progress file.
7. **Acceptance criteria as ID'd one-liners.** Given/When/Then for behaviors and EARS for "shall" rules, each with an ID that a holdout test references. A traceability check flags criteria with no test. Sources: spec-kit FR/SC IDs, BMAD `E0X-FR-xx`, Kiro.
8. **AGENTS.md as a ~100-line map plus docs/ as the system of record, with exec plans checked in.** Source: OpenAI.
9. **A private regression eval from your own merged PRs in Harbor format** (20 to 50 tasks, oracle-validated, pass^k). Rerun it on every harness, prompt or model change. Sources: SWE-bench, Harbor, Anthropic evals.
10. **Mutation testing on changed lines, in the slow lane**, to catch tests that cannot fail. Source: Meta ACH, Böckeler.
11. **Scheduled garbage-collection agents** (doc gardening, golden-principle drift) as small PRs. Add after the core loop is stable. Source: OpenAI.
12. **Agate-style exit codes** (0 done, 1 more, 2 error, 255 needs human) for any CLI loop the factory wraps, so T3 or cron can resume it.

### Skip as over-engineering for one developer

- **The $1,000/day token rule and probabilistic "satisfaction" over thousands of trajectories.** It is unpublished and expensive, and pass^k on a small task set gives the same signal.
- **Full Digital Twin Universe clones of SaaS APIs.** Use recorded fixtures or a contract-tested fake only for an external API a project really depends on.
- **"Code must not be reviewed by humans" as a blanket rule.** Keep the PR as the human gate. Allow dark lanes only for task classes with hard-to-fake checks.
- **Building your own Attractor**: DOT engine, model stylesheets, a unified LLM client and an agent loop (about 5,700 lines of spec). Reuse T3 workflows and the native Claude Code and Codex runtimes. Borrow only goal gates, the outcome contract and context fidelity.
- **Adopting Symphony's Elixir implementation as is.** It is Codex-bound, unmaintained by OpenAI, and adds an OTP runtime. Port the semantics instead.
- **Full spec-kit or BMAD ceremony for every change.** Eight files per feature and persona agents cost more review time than they save on small changes. Scale the spec to the change: a one-line intent plus ID'd criteria for small work, spec, plan and tasks only for multi-day work.
- **Spec-as-source (Tessl-style).** It is unproven, and Böckeler flags "inflexibility and non-determinism".
- **Per-worktree observability stacks (LogQL/PromQL).** Valuable at OpenAI's scale. For one developer, structured logs plus a run directory per attempt is enough until performance work demands more.

---

## Open questions

1. Can T3's workflow engine express Symphony semantics: claim states, reconciliation tick, stall timeout, backoff, and a durable per-task record? The brief says it is disabled and unverified; another agent should confirm against its source or CLI.
2. Where do holdout checks live so the implementer session truly cannot read them? Options: a separate git worktree outside the implementer's allowed paths, a separate branch fetched only by the verifier, or a Harbor verifier image. This depends on how strictly Claude Code and Codex sandboxes can deny path reads in each environment.
3. Who writes the holdout checks: the human, a spec agent in a session separate from the implementer, or both? If an agent writes them, what review keeps them from being weak?
4. Is a GitHub Issues-backed intake sufficient, or does T3 itself hold the task queue? Symphony's tracker-as-control-plane model assumes an external tracker.
5. What is the judge calibration set? It needs 10 to 20 of Philip's past PRs with human verdicts per rubric dimension.
6. Does Harbor run cleanly in this Incus container with Docker 29 (nested containers, cgroups)? Not tested here, per the read-only constraint.

## Implications for the factory

- **Verification is the architecture.** Design the verifier first: holdout store, verifier phase, outcome contract, judge rubric. Then design the implementer around it. Every reference system that claims autonomy either has this (SWE-bench, Harbor) or claims it without showing it (StrongDM).
- **Portability boundary.** The core must define a runtime-neutral agent-runner interface: session start in a workspace, turn, event stream, usage, stop, approval and input policy. Claude Code and Codex are adapters. Symphony shows what goes wrong otherwise: its spec is welded to Codex.
- **Independence is configured per environment.** Work runs reviewer and judge on the other provider. Personal runs them on Claude in a fresh session with no shared context or thread (Attractor's `fidelity` concept). This is the brief's rule, and the evaluator literature supports it.
- **Orchestration should be boring and stateless-recoverable.** Copy Symphony's tick: reconcile, validate, fetch, dispatch. Copy its retry math and workspace invariants. Recover from tracker plus filesystem. Avoid a bespoke DB until restarts prove it necessary.
- **The repo is the system of record.** Use WORKFLOW.md (policy plus prompt), AGENTS.md (map), `docs/exec-plans/`, and a per-task workpad. Mechanical checks keep them honest.
- **Measure the factory, not just the code.** Build the merged-PR Harbor eval early (vertical slice phase) so every harness change has a before/after number with pass^k. Treat the number with suspicion until transcripts are read.
- **Human gates stay at intent approval and PR merge.** Dark lanes are opt-in per task class, once that class's eval sits near 100% pass^k.

## Sources

Primary, read this session:

- https://factory.strongdm.ai/ ; /principles ; /techniques ; /techniques/dtu ; /techniques/shift-work ; /products ; /products/attractor
- https://github.com/strongdm/attractor , https://github.com/strongdm/attractorbench , https://github.com/strongdm/agate (cloned)
- https://simonwillison.net/2026/Feb/7/software-factory/
- https://delinea.com/blog/the-delinea-software-factory-building-software-with-ai
- https://github.com/openai/symphony (cloned: SPEC.md, elixir/WORKFLOW.md, elixir/AGENTS.md, orchestrator.ex)
- https://openai.com/index/open-source-codex-orchestration-symphony/
- https://openai.com/index/harness-engineering/
- https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents
- https://www.anthropic.com/engineering/harness-design-long-running-apps
- https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents
- https://martinfowler.com/articles/exploring-gen-ai/harness-engineering.html
- https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html
- https://github.com/github/spec-kit (cloned)
- https://kiro.dev/docs/specs/ ; /feature-specs/ ; /correctness/
- https://github.com/bmad-code-org/BMAD-METHOD (cloned)
- https://www.danshapiro.com/blog/2026/01/the-five-levels-from-spicy-autocomplete-to-the-software-factory/
- https://addyosmani.com/blog/software-factories/
- https://github.com/harbor-framework/harbor (cloned)
- https://github.com/SWE-bench/SWE-bench (cloned)
- https://arxiv.org/abs/2501.12862

Secondary (used only for orientation or flagged as such): Delinea acquisition coverage (https://delinea.com/news/delinea-acquires-strongdm-to-secure-ai-with-continuous-authorization), Tessl status (search results), Meta ACH follow-up blog.
