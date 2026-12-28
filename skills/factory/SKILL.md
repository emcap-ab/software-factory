---
name: factory
description: Use when the user types /factory or asks the factory to build, fix or change something in a repository. Takes a request (an issue, a ticket or a one-line prompt) to a tested local branch that a reviewer in a separate session has checked against every acceptance criterion. At most three review rounds.
---

# Factory: from request to a verified branch

A run is one line of six checkpoints. Each step ends in something another person can check, and the next step starts only from that.

| Step | Ends with |
|---|---|
| 1. Understand | acceptance criteria the user confirmed, and the commands |
| 2. Plan | a plan sized to the task |
| 3. Build | a commit where every command passes |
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
2. Find the setup, build, test and lint commands in `AGENTS.md`, `CLAUDE.md` or CI. Otherwise work them out from the repository.
3. Write acceptance criteria `AC-1` to `AC-n`. The user may write loosely; making the criteria checkable is your job. Each criterion needs a clear end that the reviewer can check: an input and its expected result, a command and its expected output, or a limit. Write the cases themselves as the criterion, such as "these five inputs give these outputs", for what matters in this repository. A rule with examples, such as "strip accents, for example Café", still has no end, because the reviewer tests cases you did not list. Add a criterion for an edge case only when the user would care about it. For a question the code does not answer, choose the conventional option and list it as an assumption.
4. Show the user the criteria and assumptions in plain words, with any open question and the exact lines you will add to `AGENTS.md` (see step 3.2), and ask whether to build this. In a background run, end with `Needs you:` and the criteria; the user answers when the run resumes. Skip this only when the user's criteria were already concrete and you added nothing, or when the user said not to ask. Once confirmed, the criteria are the whole scope. Do not add or widen one later without asking the user again.

## 2. Plan

Cover the goal, the files, the tests, the risks and the assumptions. A one-file fix gets three lines. For a large or ambiguous task, have the advisor check the plan. Keep the plan in the conversation.

## 3. Build

1. Branch `factory/<short-slug>` from the default branch or the base the user named. If the tree has changes you did not make, use a `git worktree`.
2. Keep what the repository already says. If there is no `AGENTS.md`, add one from `templates/AGENTS.md` with the commands, as the first commit. If a `CLAUDE.md` or another agent file holds instructions, take the commands from it and point to it instead of copying its text. If `AGENTS.md` exists and lacks something this run needed, such as a test command, add only the missing lines in the matching section, in the first commit. Never remove, reword or reorder a line that is there.
3. Make the change, with a test for each criterion where practical. For a large task, see "Parallel builders" below.
4. Run every command. All must pass. Note each exit code.
5. Commit everything. Review covers committed code only.

### Parallel builders

Split the work only when it falls into parts that own different files, and the contract between them fits in a few lines. Otherwise build it yourself. At most four builders.

1. Write the contract: the parts, the files each part owns, and the interfaces between them.
2. For each part, create its own checkout from your branch's last commit: `git worktree add -b factory/<slug>-<part> <tmp>/build-<part> <sha>`.
3. Start the builders in parallel on your own runtime, each in its own checkout, and wait for all of them. If you cannot use your own model, build it yourself. Claude Code example:
   `cd <tmp>/build-<part> && timeout 45m claude -p --model <your model> --effort high --permission-mode acceptEdits --allowedTools Bash Read Edit Write --add-dir <this skill's folder> -- "<brief>" < /dev/null > <tmp>/build-<part>.md`
   The brief holds: "Read `<this skill's folder>/roles/builder.md` and follow it", the contract, the part, its files, the criteria it serves and the commands.
4. Join the parts one at a time: read the builder's report, commit only the files that part owns in its checkout, and merge its branch into yours. A conflict or a broken interface means the contract was wrong; fix it yourself.
5. Run every command on the joined result, fix and commit. Remove the builder checkouts and branches. Then go to step 4.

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

The brief holds only: "Read `<this skill's folder>/roles/reviewer.md` and follow it", the review directory, the base and head SHA, the request, the criteria, the commands, and from round two the previous head SHA and the earlier findings with how you resolved each. Leave out your own view of the change. Remove the worktree after the round.

## 5. Fix

Fix every `must-fix`. When a finding lists several places with the same problem, fix the pattern everywhere in the change, not only the places listed. Fix a `should` only if a round remains to check it. Never act on the reviewer's out-of-scope list: it goes to the user as suggestions in the report. If you disagree, give a concrete reason; the next review decides. Run the commands, commit, and go back to step 4 with the same reviewer model in a fresh session.

If round two still has a `must-fix`, or a finding came back after you fixed it, do not patch again. Step back and reconsider the approach with the advisor, and change it if it is the cause. After round three without approval, stop and hand the branch over as **not verified** with the open findings, and say whether you think the approach is wrong and what you would try instead.

## 6. Done

Done holds only when, for the final commit:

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

Tag each observed signal once, in priority order: `test-gap` (review found a defect despite passing tests), `repeat` (a defect returned after a fix), `criteria` (unclear criteria caused rework), `correction` (the user corrected the work, not a routine approval), `round-three` (three reviews). Never log prompts, code or findings.

Count the current run and up to nine previous runs. Suggest the first current tag seen in at least three distinct runs, but only if no suggestion was made in the previous ten entries. Add one sentence to the report with the count, a question worth testing and an offer to collect cases. Otherwise say nothing about evals. Never run an eval or change rules on your own.

### Report

Report: the branch and head SHA, what changed, a table of criteria with the reviewer's evidence, the commands with results, the reviewer's model and rounds (and that the review was weaker if the reviewer was from your own family), assumptions, open questions, the reviewer's out-of-scope suggestions, and any suggested `AGENTS.md` change. Do not push, open a PR or merge unless asked.

## When to ask

Ask once, briefly, with your recommendation. In a background run, end with `Needs you: <question>` and stop.

- The criteria, before you build (step 1).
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
