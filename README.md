# Software Factory

**Change the model. Keep the way you work.**

Give `/factory` a goal. Get a local Git branch and an independent review of the exact commit, with evidence for each agreed outcome.

![You describe it. An agent builds it. Another checks it.](docs/factory-flow.svg)

Three Markdown skills for Claude Code, Codex and OpenCode. They use your project's tools, tests and conventions. No extra service to run.

## Install

```sh
npx skills add emcap-ab/software-factory -g
```

Pick your agents, then run [`/factory-setup`](skills/factory-setup/SKILL.md) once per machine. It checks model access, recommends the strongest available models by role and saves only the choices you approve.

## Update

```sh
npx skills update -g
```

## Use

```text
/factory Export orders as CSV.
```

**Which orders should Finance receive?** Say you agree on paid orders only. Try three orders: `101` is paid, `102` is cancelled and `103` is unpaid.

```diff
- Exclude unpaid     → 101, 102
+ Include only paid  → 101
```

Both rules pass a test that covers only paid and unpaid orders. **Order 102 exposes the bug.** The agent fixes the filter, adds a regression test and opens the downloaded CSV to confirm it contains only `101`.

## What counts as done?

1. **Agree on the outcome.** You confirm the cases. The lead agent chooses a check for each before coding.
2. **Keep one writer.** Builders can work in separate Git worktrees. Only the lead commits. It checks the combined change before review.
3. **Check the result independently.** The [reviewer](skills/factory/roles/reviewer.md) gets the request, the cases and its own checkout, not the builder's assessment. It reruns the checks and reports what it observed for each case.

Approval belongs to the commit. Change it and the checks and review must run again. If a required check is missing or three rounds end without approval, the result is **not verified**. You decide whether to push, open a PR or merge.

<details>
<summary>What if the work spans several deliveries?</summary>

There's still [one plan and one review loop](skills/factory/deliveries.md). A change to a PDF exporter calls for rechecking its dependents and the complete download flow. An unrelated CSV check can still stand.

</details>

<details>
<summary>What happens when a stronger model becomes available?</summary>

Every new run checks the [current catalogs](skills/factory-setup/catalogs.md) and suggests upgrades, even if your saved models still work. Review normally uses a different model family. A same-family review is flagged as a weaker check.

You decide whether to switch. If you named a model or the ranking is unclear, the factory keeps your choice. Retries and resumes keep the same models. Only `/factory-setup` changes your defaults.

</details>

## Evaluate the factory

`/factory` checks the change. [`/factory-eval`](skills/factory-eval/SKILL.md) checks the way you work.

| Question | Command |
|---|---|
| Would it offer an upgrade without switching? | `/factory-eval behavior` |
| Would the reviewer catch the bug and accept the fix? | `/factory-eval review` |
| Which reviewer does better on the same cases? | `/factory-eval compare <alternative>` |
| Would the full workflow catch order 102? | `/factory-eval workflow` |

Use `/factory-eval collect` to prepare cases without running them. Confirm the answer key and budget before trials.

[Behavior trials](skills/factory-eval/experiments.md) test a decision without tools. Workflow trials run in a sandbox with a separate check of the outcome. Both can compare one change at a time. An eval never changes the rules or approves live work.

<details>
<summary>How does the factory spot recurring problems?</summary>

After review, the factory records commit IDs and tags in a [private local log](skills/factory/SKILL.md#learn-from-the-run), never prompts, code or findings. A signal in three of the last ten runs can trigger a suggestion, followed by ten quiet runs. It never starts an eval on its own.

</details>

## Working on the factory

Keep project rules in the project's `AGENTS.md`. For recurring bugs, prefer a check that fails before the fix and passes after it.

```sh
node scripts/check-skills.mjs
```

Run from the repository root with Node.js 22+ to check skill headers, references and model flags. [CI](.github/workflows/check.yml) also compares both installations with the source.

For model selection, use the [decision cases](evals/models/cases.md) and keep the [answer key](evals/models/answers.md) out of the trial. For workflow changes, try a scratch repository with a case its tests miss.

[Workflow](skills/factory/SKILL.md) · [Model selection](skills/factory-setup/SKILL.md#recommended-models) · [Design decisions](docs/decisions.md)
