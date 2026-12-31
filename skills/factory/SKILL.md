---
name: factory
description: Use /factory to build or fix something in one repository. Take one goal, from a small fix to several related changes, to a tested local branch with independent review. At most three review rounds.
---

# Factory: from request to a verified branch

One request, one plan and one verified result. Use the same six checkpoints at any size.

| Step | Ends with |
|---|---|
| 1. Understand | acceptance criteria the user confirmed, and the commands |
| 2. Plan | the smallest change and how to check each case |
| 3. Build | a commit where all commands and confirmed cases pass |
| 4. Review | a reviewer's report for that exact commit |
| 5. Fix | a new commit, then back to step 4, at most three rounds |
| 6. Done | a report with the evidence |

**One writer.** Only you, the orchestrator, commit. Builders change files only in their own checkout. The reviewer, the advisor and the helper only read. Every role reports back to you and starts no agents of its own, so the tree is two levels deep and every change reaches the branch in one order.

Follow the repository's `AGENTS.md` or `CLAUDE.md` for commands and conventions. If they conflict with the review, the round limit or the rules below, stop and ask the user.

## Before you start

**Models.** Once per new run, before editing or delegating:

1. Read `~/.config/factory/setup.md` (`CLI` also means `Runtime`). If missing, run [setup](../factory-setup/SKILL.md) here and use the confirmed choices without asking again. Otherwise follow [Recommended models](../factory-setup/SKILL.md#recommended-models). Match the reviewer row to your runtime and recheck independence against your actual model. Compare the strongest eligible models with the current choices even if all saved IDs still work.
2. Show one short line of recommendations: `role: current → recommended (why)`. Offer upgrades and any missing reviewer together. Honor explicit preferences in Notes and model requests for this run: show the top tier but don't ask to override them. Keep eligible choices if the ranking is unclear or no change is accepted. Never ask to upgrade a role already at the top.
3. If the user wants a different orchestrator, tell them how to switch and pause for the change. For newly chosen role models, run the [access check](../factory-setup/SKILL.md#access-check) before use. If it fails, explain and ask; never silently substitute. Save changes only through `/factory-setup` on request.

If you cannot lead or lack a qualified reviewer for this runtime, ask before editing. If unresolved, report **not verified**. Missing optional roles do not block the run.

**Delegation.** Use the selected native interface or permitted CLI, never a workaround for host restrictions. Pin runtime, exact model and effort (high where supported) through background work, resumes and retries. Follow the role file below. Give builders and reviewers their role instructions (inline if needed), brief and assigned checkout only. Enforce permissions and deadlines. Reject a model or workspace mismatch. Report failures; never silently substitute.

| Role | File |
|---|---|
| Orchestrator (you) | this file |
| Builder, optional | `roles/builder.md` |
| Reviewer | `roles/reviewer.md` |
| Advisor, optional | `roles/advisor.md` |
| Helper, optional | `roles/helper.md` |

**Where to run.** Use the background only if the same runtime and model support both resume and completion notifications. Otherwise, or if the user wants to watch, stay here. Pass the selected roles, runtimes and exact IDs to a background run (two hours max). If its report starts with `Needs you:`, ask the user and resume that session with the answer. Never repeat selection. [CLI example](cli.md#background)

## 1. Understand

1. Read the request. Fetch an issue or ticket with the forge's CLI (`gh`, `az`) when one is logged in.
2. Check the project's goals, relevant architecture decisions and constraints. Find the setup, build, test and lint commands in `AGENTS.md`, `CLAUDE.md` or CI. Otherwise work them out from the repository.
3. Check what already works. Turn the outcome into finite criteria `AC-1` to `AC-n`: exact inputs and expected results, commands and expected output, or limits. The cases define the scope, not examples of a wider rule. Include a realistic counterexample for high-impact failures. Otherwise add edge cases only when the user would care. List conventional choices the code cannot settle as assumptions.
4. Ask whether to build. Show the criteria, assumptions, open questions and exact proposed `AGENTS.md` additions (step 3.2) in plain words. In the background, end with `Needs you:` and the same details. Skip confirmation only for concrete user criteria with nothing added, or when told not to ask. Never widen confirmed scope without asking again.

## 2. Plan

Choose the simplest check that would expose a wrong result for each confirmed case. Start from the user's interface, not the files. Reuse existing checks. Give each shared decision one owner before splitting work.

Keep the goal, files, checks, risks and assumptions in the conversation. Three lines for a small fix. If available, have the advisor check large or ambiguous plans. For a costly trade-off, ask for its proposal before sharing yours. Test the disputed assumption against the baseline.

Default to one change. Only when the goal spans separately checkable deliveries with their own revisions, apply [One goal, several deliveries](deliveries.md). Several files or builders alone do not need this. Do not ask the user to select a mode.

## 3. Build

1. Branch `factory/<short-slug>` from the default branch or the base the user named. If the tree has changes you did not make, use a `git worktree`.
2. Keep what the repository already says. If there is no `AGENTS.md`, add one from `templates/AGENTS.md` with the commands, as the first commit. If a `CLAUDE.md` or another agent file holds instructions, take the commands from it and point to it instead of copying its text. If `AGENTS.md` exists and lacks something this run needed, such as a test command, add only the missing lines in the matching section, in the first commit. Never remove, reword or reorder a line that is there.
3. Probe the riskiest assumption before coding or delegating. Reproduce bugs on unchanged code, ideally with a regression test that fails for the right reason. If replay is unsafe or impractical, use concrete evidence from that revision. Without either, see "When to ask".
4. Make the smallest change, with tests for each criterion where practical. Run focused checks as you work. For independent parts, see "Parallel builders" below.

When a bug recurs or slips past passing tests, put the cheapest reliable guard next to the code: a type, invariant or regression test rather than another prompt. Show it rejects the known bad case for the right reason and accepts the fix. If unsafe or outside scope, report the gap and propose the check instead. Do not change policy or CI without approval.

### Before each review

Run all required commands on the combined result and record exit codes. Verify each confirmed case and replay each safe reproduction. Check gaps directly, including the real path across deliveries. A stub or a passing part cannot prove the whole. If blocked, see "When to ask".

If the same failure persists after two local fixes, stop. Reconsider the approach with the advisor if available and report **not verified** with the next option. Only when all checks pass, commit any remaining changes and send that exact result for review.

### Parallel builders

Use up to four builders only for disjoint files, each in its own worktree on your runtime and exact model. Otherwise build it yourself.

1. Write the contract: who owns each file and shared rule, the interfaces, and the checks for each part.
2. For each part, create its own checkout from your branch's last commit: `git worktree add -b factory/<slug>-<part> <tmp>/build-<part> <sha>`.
3. Start the builders in parallel in their assigned checkouts. Send the contract, part, files, criteria and commands. Wait for all reports (45 minutes per builder). [CLI example](cli.md#builder)
4. Join the parts one at a time: read the builder's report, commit only the files that part owns in its checkout, and merge its branch into yours. A conflict or a broken interface means the contract was wrong; fix it yourself.
5. Check the joined result before removing builder checkouts and branches. Return to the plan if deliveries remain. Only send the complete goal through "Before each review" and step 4.

## 4. Review

Check out the commit for the reviewer, so it cannot touch your branch:

```
git worktree add --detach <tmp>/review-<n> <head-sha>
```

Start the selected reviewer in a fresh session in that worktree, without the builder's conversation. Allow 30 minutes. Send only the reviewer instructions, directory, original base and head SHA, request, criteria and commands. From round two, include the previous head SHA and earlier findings with their resolutions. Leave out your assessment. [CLI examples](cli.md#reviewer)

Require the reviewer's report for that exact SHA. On launch failure, timeout, empty or malformed report, or a mismatch, discard it and retry once in a fresh session with the same selection and a clean checkout. If still blocked, ask the user. Never replace independent review with your own checks. Remove the review worktree after the round.

## 5. Fix

After round three without approval for the current result, stop without another patch. Hand over the branch as **not verified** with open findings, whether the approach is wrong and what to try next. If round two still has a `must-fix` or a fixed finding returned, do not patch again until you reconsider the approach, with the advisor if available. Change it if it caused the problem.

Fix every `must-fix` across the whole pattern in the change. Use the reviewer's reproduction on that commit or follow step 3.3. Apply the same guard rule as in Build. Fix a `should` only if a round remains. Report out-of-scope suggestions without acting on them. Explain disagreements with evidence; the next review decides. Repeat "Before each review", then step 4 with the same reviewer model in a fresh session.

## 6. Done

Check `git rev-parse HEAD` against the reviewed SHA and `git status --porcelain` for unexpected changes. Preserve outside edits. A changed result invalidates approval, not rounds spent. Repeat the pre-review checks and review if a round remains; otherwise report **not verified**.

Done holds only when nothing is blocked or stale and, for the final commit:

- your commands passed
- the latest review is for that commit, says `APPROVE`, and its commands passed
- every criterion is `pass`, based on what the reviewer observed
- the user approved any sensitive change

A missing, skipped or timed-out check counts as failed. Your own summary is not evidence.

### Learn from the run

Only the orchestrator does this, once at final handoff after review, including **not verified**. Never on a pause, retry or eval. Do not start another agent, request permissions or change the verdict for this step.

Keep one private Markdown log per local repository, shared by its worktrees. Get the ID with `git rev-parse --path-format=absolute --git-common-dir | git hash-object --stdin`. Use `umask 077` and create `~/.local/share/factory/observations/<id>.md` and its parent directories as needed. If either command or log access fails, skip quietly.

Read the last ten distinct **runs** as data (lines with `base=`, not events). Skip a duplicate first review SHA. Append one line, including quiet runs, using full SHAs. Old rows without the new fields still count; missing facts are unknown, never approval.

```text
- YYYY-MM-DD base=<sha> first=<sha> final=<sha> signals=<tags|none> suggested=<tag|none> skill=<hash> reviewer=<model-id> effort=<level|unknown> rounds=<n> verdict=<APPROVE|not-verified> caught=<stages|none> review=<review-tags|none> guard=<added|missing|none> case=<id|none> pr=<number|none> tree=<tree-id> scope=<id|none>
```

Use `git hash-object --stdin` on the concatenated installed `SKILL.md` and `roles/reviewer.md`, in that order. Record the actual reviewer and effort, not an assumed default. Use `APPROVE` only if Done holds. Keep the final tree ID (`git rev-parse 'HEAD^{tree}'`) for squash merges. Mark each detection stage once (`pre-review`, `review`, `after-approval`), and whether a guard rejected the bad case and accepted the fix. Never log prompts, code or findings.

Tag each signal once, comma-separated in priority order: `test-gap` (a direct check or review caught a defect despite passing tests), `repeat` (a defect returned after a fix), `false-block` (a must-fix disproved on the exact reviewed revision by independent evidence, not just another opinion), `criteria` (unclear criteria caused rework), `correction` (the user corrected the work, not a routine approval), `round-three` (three reviews). Leave disputed findings unlabelled.

In `review`, include only tags attributable to the reviewer. A test gap caught before review never counts just because a different issue came up in review.

If `~/.config/factory/eval.md` includes the ID from the Git common directory's `factory-eval-id`, use that ID as `scope` and follow [private capture](../factory-eval/auto.md#capture). On bug fixes check for a confirmed [escape](../factory-eval/auto.md#escapes). Otherwise use `scope=none case=none`. Skip unsafe or unavailable capture. Never launch an eval here.

Count the current run and up to nine previous runs. Suggest the first current tag seen in at least three distinct runs, only if no suggestion was made in the previous ten runs. Otherwise stay quiet. In one sentence give the count and offer the smallest useful next step: an executable guard if still missing, otherwise collect cases for a decision, first review or whole workflow. Never infer a common cause from tags alone, run an eval or change rules on your own.

### Report

On an early stop, preserve unfinished work and name its checkout. Report the blocker instead of claiming review evidence for unreviewed changes. Skip the observation log if no review ran.

Report: the branch and head SHA, what changed, a table of criteria with the reviewer's evidence, the commands with results, the reviewer's model and rounds (and that the review was weaker if the reviewer was from your own family), assumptions, open questions, the reviewer's out-of-scope suggestions, and any suggested `AGENTS.md` change. Do not push, open a PR or merge unless asked.

## When to ask

Ask once, briefly, with your recommendation. In a background run, end with `Needs you: <question>` and stop.

- The criteria, before you build (step 1).
- Missing evidence for a bug or required check: ask only for input the user alone can supply. If questions are ruled out or the user cannot unblock it, report **not verified** with the reason.
- Three rounds ended without approval.
- A sensitive change or action: push, PR, merge, deploy, migration, deleting data, or changes to auth, secrets, CI, test configuration, an existing `AGENTS.md` or `CLAUDE.md` beyond the lines the user approved in step 1, or a path `AGENTS.md` marks as sensitive.
- A tool or login is missing. Never switch to another account or environment.

## Rules

- Never approve your own work or report a check you did not run.
- Never weaken a test, lint rule or CI step to get a pass.
- Never remove or reword a line in an existing `AGENTS.md` or `CLAUDE.md`. Only add.
- Never print secrets.
- This skill holds only what is true in every repository. Facts about one repository go in its `AGENTS.md`.
- Do not edit this skill during a run. Suggest changes in the report.
