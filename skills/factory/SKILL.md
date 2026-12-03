---
name: factory
description: Use when the user types /factory or asks the factory to build, fix or change something in a repository. Takes a request (an issue, a ticket or a one-line prompt) to a tested local branch that a reviewer in a separate session has checked against every acceptance criterion. At most three review rounds. Works in Claude Code, Codex, OpenCode and T3 Code.
---

# Factory: from request to a verified branch

The request is what the user asked for: an issue, a ticket, or a sentence. Follow the repository's own instructions (`AGENTS.md`, `CLAUDE.md`) for commands, conventions and local restrictions. If they conflict with the review, the round limit or the approval rules below, stop and tell the user. Do not resolve that conflict yourself.

## Models

These are recommendations, not rules. Change them here when better models arrive.

| Role | Recommended | Used for |
|---|---|---|
| Implementer | `claude-opus-5-5`, effort `high` | Steps 1 to 5. This is the model of the session you run in; the user picks it when starting the session. |
| Advisor | `claude-fable-5-2`, at most 15 minutes | Optional, for hard parts: a plan for a large or ambiguous task, a design choice, or a problem that two attempts did not solve. |
| Reviewer on Codex | `gpt-6.2-sol`, reasoning effort `high` | Step 4, when the implementer is not Codex. |
| Reviewer on Claude | `claude-fable-5-2` | Step 4, when the implementer is Codex, or when Codex is not available. |
| Helper | `claude-haiku-5-5`. Also good: `gpt-6-luna`, or a local model such as `emcap/qwen-coder` through OpenCode | Optional. Small chores, and holding context you can ask about later (see below). |

At the start of a run, ask the user once which reviewer, advisor and helper models to use, and offer the recommended ones as the default. Skip the question when the request already names the models, or when no one can answer (a non-interactive run), and use the recommended models. If the session's model differs from the recommended implementer, mention it once and continue. If a chosen advisor or reviewer model is not available, use the CLI's default model and say so in the report. The helper has its own rule below.

To consult the advisor, send it the question with only the context it needs, read-only:

```
timeout 15m claude -p --model <advisor model> --permission-mode plan -- "<question>" < /dev/null
```

The advisor gives advice. You still decide, and the advisor does not count as a reviewer.

The helper is a small, fast model that saves your time and your context. Use it to:

- do small chores: summarize a long log or test output, find where something is used, draft a commit message
- hold context: have it read something large once (a long issue thread, a big module, a spec) and ask it questions later in the same session

All helper commands are read-only. Keep the session ID and ask later questions in the same session:

- Claude: start with `timeout 5m claude -p --model <helper model> --permission-mode plan --session-id <new uuid> -- "<task>" < /dev/null`. Ask later with `timeout 5m claude -p --resume <uuid> --permission-mode plan -- "<question>" < /dev/null`.
- Codex: start with `timeout 5m codex exec --sandbox read-only -m <helper model> --json "<task>" < /dev/null` and take `thread_id` from the output. Ask later with `timeout 5m codex exec resume -c sandbox_mode='"read-only"' -m <helper model> <thread_id> "<question>" < /dev/null`.
- OpenCode: `timeout 5m opencode run -m <helper model> --agent plan "<task>" < /dev/null`, one run per chore.

Check what the helper returns before you use it; it can be wrong. The helper never reviews, advises, decides or edits files. Use only a model from a provider this environment already uses (a CLI logged in here, or a local model), never an outside service such as OpenCode's free hosted models. If the helper fails or times out, do the work yourself and stop using it for the rest of the run. Do not swap in another model.

## 1. Understand

1. Read the request. For an issue or ticket, fetch it with the forge's CLI (`gh`, `az`) when one is logged in.
2. Write numbered acceptance criteria, `AC-1` to `AC-n`. Each one must be something a reviewer can check. Copy the user's own criteria word for word. You may add criteria, but each one you add needs a clear end: a concrete example or a finite rule, never "all X". Never drop or reword the user's.
3. Find the setup, build, test and lint commands in `AGENTS.md`, `CLAUDE.md` or CI config. If they are missing, work them out from the repository (`package.json`, `Makefile`). If there is no test runner, choose a command that runs the changed code.
4. If a question would change what gets built and the code and docs do not answer it, ask the user (see "When to involve the user"). Otherwise choose the conventional option and list it as an assumption. Ask the model question (see "Models") in the same message.

## 2. Plan

Write a plan sized to the task. A one-file fix gets three lines. Cover the goal, the files to change, the tests to add, the risks and your assumptions. Keep it in the conversation. Do not commit it. For a large or ambiguous task, have the advisor (see "Models") check the plan first.

## 3. Implement

1. Create the branch `factory/<short-slug>` from the default branch, or from the base the user named. If the working tree has uncommitted changes you did not make, do the work in a `git worktree` instead.
2. If the repository has no `AGENTS.md`, add one from `templates/AGENTS.md` in this skill's folder, holding the commands you found, as the branch's first commit. The user keeps or drops that commit. Do not edit an existing `AGENTS.md` without approval.
3. Make the change. Add or update tests for each criterion where a test is practical.
4. Run the setup, build, test and lint commands. Everything must pass before review. Note each command and its exit code.
5. Commit everything. The review covers committed code only.

## 4. Independent review

The reviewer works in a throwaway checkout of the exact commit, so it cannot touch your branch:

```
git worktree add --detach <tmp>/review-<n> <head-sha>
```

Start the reviewer in that directory. It must be a different session from yours, and preferably a different provider. Use the first option that works:

1. **Another provider.** Its CLI is installed and logged in.
   - From anything except Codex: `timeout 30m codex exec -C <tmp>/review-<n> --sandbox workspace-write -m <model> -c model_reasoning_effort="high" -o <tmp>/review-<n>.md "<brief>" < /dev/null`
   - From Codex: `cd <tmp>/review-<n> && timeout 30m claude -p --model <model> --permission-mode acceptEdits --allowedTools Bash --add-dir <this skill's folder> -- "<brief>" < /dev/null > <tmp>/review-<n>.md`
2. **Same provider, fresh session.** The command above with your own CLI. In OpenCode, use `opencode run "<brief>"`. A subagent also works if it starts with an empty conversation (not a fork of yours).

Keep `< /dev/null`; without it the CLI waits for input and hangs. If the command fails, times out or writes an empty or malformed report, try it once more with a new output file, then move to the next option. If no option works, tell the user.

The brief contains only these items:
- the line "Read `<this skill's folder>/roles/reviewer.md` and follow it"
- the review directory, the base SHA and the head SHA
- the request, the acceptance criteria, and the setup, build, test and lint commands
- from round two on, the earlier findings and how you resolved each one

Leave out your own assessment of the change. Remove the review worktree when the round ends.

## 5. Fix and repeat

There are at most three review rounds. Fix every `must-fix` finding. Fix a `should` finding only if a round remains to review the fix. If you disagree with a finding, give a concrete reason; the next reviewer sees it and decides. After each fix, run the commands, commit, and start a new round with a new reviewer session.

If the third round does not approve, stop. Hand the branch over as **not verified**, with the open findings (see "When to involve the user"). The user decides what happens next.

## 6. Done

A change is done only when all of these hold for the final head SHA:

- You ran the setup, build, test and lint commands and they passed.
- The latest review is a complete report for that SHA, with verdict `APPROVE`, and the reviewer's own commands passed.
- Every acceptance criterion is `pass`, with an observation the reviewer made, not a reference to the implementer's tests.
- The user has approved any sensitive change (see below).

A missing, skipped or timed-out check counts as failed. Your own summary is never evidence.

Report to the user:
- the branch and head SHA, and what changed
- a table of each criterion with the reviewer's verdict and evidence
- the commands you and the reviewer ran, with their results
- the reviewer's provider, model and the number of rounds
- assumptions and open questions

Do not push, open a PR or merge unless the user asked for it. When they do, use the report as the PR description.

## When to involve the user

Ask only in these cases. Ask once, briefly, and give your recommendation.

- At the start of a run: which reviewer, advisor and helper models to use (see "Models").
- The request is ambiguous in a way that changes the result.
- Three review rounds ended without approval.
- A sensitive change or action: pushing, opening a PR, merging, deploying, database migrations, deleting data, or changing auth, secrets, CI configuration, test configuration, an existing `AGENTS.md` or `CLAUDE.md`. Also any path that `AGENTS.md` marks as sensitive.
- A tool or login you need is missing. Say what is missing. Do not switch to another account or environment.

## Rules

- This skill holds only what is true in every repository. Facts about one repository (commands, paths, conventions, pitfalls) belong in that repository's `AGENTS.md`.
- Do not edit this skill during a run. If the run teaches you something about this repository, propose an `AGENTS.md` change in the report. If it teaches you something about the workflow itself, suggest the skill change in the report and let the user decide.
- Never approve your own work, and never report a check you did not run.
- Never weaken a test, a lint rule or a CI step to get a pass.
- Never print secrets, tokens or credentials.
