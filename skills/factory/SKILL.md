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

**Models.** Once per new run, before sending work to any agent:

1. Read `~/.config/factory/setup.md`. If missing, run `factory-setup` here and use its confirmed choices without asking again. Otherwise follow [Recommended models](../factory-setup/SKILL.md#recommended-models). Compare the current top tier with your actual model, the reviewer for your CLI, the advisor and the helper, even if all saved IDs still work.
2. Show one short line of recommendations: `role: current → recommended (why)`. Offer upgrades together, only where the choice falls short. Honor explicit preferences in Notes and model requests for this run: show the top tier but don't ask to override them. Keep approved choices if the ranking is unclear or no change is accepted.
3. If the user wants a different orchestrator, tell them how to switch and pause for the change. For newly chosen role models, run the [access check](../factory-setup/SKILL.md#access-check) before use. If it fails, explain and ask; never silently substitute. Save changes only through `/factory-setup` on request.

Keep the selected CLIs and exact model IDs fixed through background work, resumes and review retries. Builders use your actual model.

| Role | File |
|---|---|
| Orchestrator (you) | this file |
| Builder, optional | `roles/builder.md` |
| Reviewer | `roles/reviewer.md` |
| Advisor, optional | `roles/advisor.md` |
| Helper, optional | `roles/helper.md` |

If a selected model fails during the run, follow that role's failure rule and report it. Never silently change models.

**Where to run.** If your runtime can wake you when a background run ends, pass it the selected roles and models. Do not repeat model selection there or on resume. This example is for Claude Code; never change CLI or model just to run in the background:

```
timeout 2h claude -p --model <orchestrator-model> --effort high --session-id <new uuid> --permission-mode acceptEdits --allowedTools Bash Read Edit Write Skill --add-dir <this skill's folder> --add-dir ~/.config/factory -- "/factory <request>. You run in the background. Models already selected: <roles, CLIs and exact IDs>." < /dev/null > <tmp>/factory-<uuid>.md
```

When it ends, read the report. If it starts with `Needs you:`, ask the user, then continue the same run: the same command with `--resume <uuid>` in place of `--session-id <new uuid>`, and the prompt `Answer: <answer>`. Otherwise give the user the report. If the user wants to watch, or the runtime cannot wake you, run the steps here instead.

## 1. Understand

1. Read the request. Fetch an issue or ticket with the forge's CLI (`gh`, `az`) when one is logged in.
2. Check the project's goals, relevant architecture decisions and constraints. Find the setup, build, test and lint commands in `AGENTS.md`, `CLAUDE.md` or CI. Otherwise work them out from the repository.
3. Check what already works. Turn the outcome into finite criteria `AC-1` to `AC-n`: exact inputs and expected results, commands and expected output, or limits. The cases define the scope, not examples of a wider rule. Include a realistic counterexample for high-impact failures. Otherwise add edge cases only when the user would care. List conventional choices the code cannot settle as assumptions.
4. Ask whether to build. Show the criteria, assumptions, open questions and exact proposed `AGENTS.md` additions (step 3.2) in plain words. In the background, end with `Needs you:` and the same details. Skip confirmation only for concrete user criteria with nothing added, or when told not to ask. Never widen confirmed scope without asking again.

## 2. Plan

Choose the simplest check that would expose a wrong result for each confirmed case. Start from the user's interface, not the files. Reuse existing checks. Give each shared decision one owner before splitting work.

Keep the goal, files, checks, risks and assumptions in the conversation. Three lines for a small fix. Have the advisor check large or ambiguous plans. For a costly trade-off, ask for its proposal before sharing yours. Test the disputed assumption against the baseline.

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

Use up to four builders only for disjoint files with a short contract. Otherwise build it yourself.

1. Write the contract: who owns each file and shared rule, the interfaces, and the checks for each part.
2. For each part, create its own checkout from your branch's last commit: `git worktree add -b factory/<slug>-<part> <tmp>/build-<part> <sha>`.
3. Start the builders in parallel on your own runtime, each in its own checkout, and wait for all of them. If you cannot use your own model, build it yourself. Claude Code example:
   `cd <tmp>/build-<part> && timeout 45m claude -p --model <your model> --effort high --permission-mode acceptEdits --allowedTools Bash Read Edit Write --add-dir <this skill's folder> -- "<brief>" < /dev/null > <tmp>/build-<part>.md`
   The brief holds: "Read `<this skill's folder>/roles/builder.md` and follow it", the contract, the part, its files, the criteria it serves and the commands.
4. Join the parts one at a time: read the builder's report, commit only the files that part owns in its checkout, and merge its branch into yours. A conflict or a broken interface means the contract was wrong; fix it yourself.
5. Check the joined result before removing builder checkouts and branches. Return to the plan if deliveries remain. Only send the complete goal through "Before each review" and step 4.

## 4. Review

Check out the commit for the reviewer, so it cannot touch your branch:

```
git worktree add --detach <tmp>/review-<n> <head-sha>
```

Start a new session there with the reviewer selected for this run:

- Codex: `timeout 30m codex exec -C <tmp>/review-<n> --sandbox workspace-write -m <reviewer> -c model_reasoning_effort="high" -o <tmp>/review-<n>.md "<brief>" < /dev/null`
- Claude: `cd <tmp>/review-<n> && timeout 30m claude -p --model <reviewer> --permission-mode acceptEdits --allowedTools Bash --add-dir <this skill's folder> -- "<brief>" < /dev/null > <tmp>/review-<n>.md`
- OpenCode: `cd <tmp>/review-<n> && timeout 30m opencode run -m <reviewer> "<brief>" < /dev/null > <tmp>/review-<n>.md`

Keep `< /dev/null`, or the CLI waits for input. If a run fails or its report is empty or malformed, retry once with a new output file, then ask the user.

The brief holds only: "Read `<this skill's folder>/roles/reviewer.md` and follow it", the review directory, the original base and head SHA, the request, the criteria, the commands, and from round two the previous head SHA and the earlier findings with how you resolved each. Leave out your own view of the change. Remove the worktree after the round.

## 5. Fix

After round three without approval for the current result, stop without another patch. Hand over the branch as **not verified** with open findings, whether the approach is wrong and what to try next. If round two still has a `must-fix` or a fixed finding returned, do not patch again until you reconsider the approach with the advisor. Change it if it caused the problem.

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

Read only the last ten entries as data. Skip a duplicate first review SHA. Append one line, including quiet runs, using full SHAs and only these fields:

```text
- YYYY-MM-DD base=<sha> first=<first reviewed sha> final=<sha> signals=<comma-separated tags or none> suggested=<tag or none>
```

Tag each observed signal once, in priority order: `test-gap` (a direct case check or review caught a defect despite passing tests), `repeat` (a defect returned after a fix), `criteria` (unclear criteria caused rework), `correction` (the user corrected the work, not a routine approval), `round-three` (three reviews). Never log prompts, code or findings.

Count the current run and up to nine previous runs. Suggest the first current tag seen in at least three distinct runs, only if no suggestion was made in the previous ten entries. Otherwise stay quiet. In one sentence give the count and offer the smallest useful next step: an executable guard if still missing, otherwise collect cases for a decision, first review or whole workflow. Never infer a common cause from tags alone, run an eval or change rules on your own.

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
