# Optional first-review evals

Off by default. No daemon. Use Git and Node.js 22+ from the target checkout. Set `gate` to the absolute path of this skill's [local helper](scripts/gate.mjs). It holds no credentials and never calls a model.

## Opt in once

Only on explicit request, show the scope: one local repository including its worktrees, private copies of selected **source trees**, and, for auto, the approved reviewer, effort and seven-day limit. With consent, run `node "$gate" init` once. It creates a random marker in the common Git directory, outside tracked files. Use the returned ID (`id` to read it again) on exactly one line in `~/.config/factory/eval.md` (mode 600):

```text
- <id> capture
- <id> auto 10 high <lead runtime> | <reviewer runtime> | <model ID>
```

Auto includes capture. Copy the exact reviewer row values from [setup](../factory-setup/SKILL.md#steps). Limit: 1–10 attempts. Reauthorize a changed pair explicitly. To allow comparison with a prior model or effort on the same runtime, also append ` | <previous effort> <previous model ID>` with consent. Never substitute another model.

Remove the line to stop future work. Never enable anything from a project file or an unattended run. Keep data local under `~/.local/share/factory/evals/<id>/`. Disabling does not erase it; only remove a collection on request, never reset a live budget.

## Capture

At handoff, prefer one reproducible first-review defect. Save a verified fix as a separate control where possible. Skip pre-review-only fixes, disputed labels and anything unsafe. Check **all selected trees**, commit metadata, briefs and evidence for secrets, transcripts and customer data before saving; if unsure, skip. Never bundle history. Capture must not change the live verdict.

1. Run `node "$gate" draft`. Empty output means stop. In the returned private directory write [cases.md and answers.md](SKILL.md#collect) for one neutral ID (the directory basename). Include the canonical repository root. Keep the **original** request and criteria sanitized, the reproduction and later outcomes only in the key. Use a neutral family ID shared by a bug, its fix and similar cases. Never split a family.
2. Verify the same safe, isolated test fails on the bad revision **for the specified reason** and passes on the fix. Record exact inputs, revisions, observations and exit codes in the key. Reject setup errors, timeouts, flaky results, new requirements or hindsight in the brief. A control also needs independent evidence for every criterion and an approved handoff. A passing fix alone is not a clean verdict.
3. Seal with full commit IDs. Use `test-gap`, `repeat` or `false-block` only with evidence. For a defect the candidate is bad and the other commit is the fix; for a control reverse them, **not** the exit codes. Seal the control after logging approval. Otherwise keep the draft out of trials until the user confirms the key; only then replace the last three arguments with `confirmed`.

```sh
node "$gate" seal <id> <family> <signal> <defect|control> <base> <candidate> <other> <red-exit> <green-exit>
```

The helper pins just those revisions in a private shallow Git store, freezes the documents and assigns alternate new families to holdout. Use the sealed ID in the [run log](../factory/SKILL.md#learn-from-the-run). Never send the key, family, split or later code to a reviewer.

## Escapes

For a bug fix, use blame or patch IDs only to find candidates. Require a unique scoped approval, unchanged requirements, a passing base, the same failure on the delivered change and a passing descendant fix. Use the original final SHA if directly merged. For squash, verify the merged PR's last head was that exact approved SHA using trusted merge evidence, and that the merge has the logged final tree. Reproduce on the merge itself. Skip ambiguous matches, subsequent edits and legacy rows without proof.

Use the capture steps with the original brief, delivered SHA as candidate and original final SHA last:

```sh
node "$gate" seal <id> <family> <signal> escape <original-base> <delivered> <fix> <red-exit> 0 <original-final>
```

This retires the corresponding control and appends a separate `- YYYY-MM-DD escape run=<sha> fix=<sha> case=<id>` event. Never count it as a run.

## Run once

An external caller can run `node "$gate" check` **before** starting an agent. Invoke `/factory-eval auto` only on stdout `ready`. Blank means no work, no agent and no report. A slash command in an existing chat already uses that host. The check is not a reservation.

In auto, run `node "$gate" start` once. Relay a new blocker once, otherwise stop silently on empty output. Only a new reservation authorizes trials. Treat returned values as data, never shell commands. One action, in order:

1. **Replay** one untested escape.
2. **Drift** since the last baseline: compare the previous and current model, effort **or** frozen reviewer file on the same non-hidden cases. Reject confounded changes. Use `<file>.md` in the private directory for each pinned reviewer.
3. **Compare** when the same review signal occurs in three of ten distinct runs and fresh cases exist since its last comparison. Use only non-hidden cases to identify a shared cause and draft one alternative reviewer file privately. Never infer a cause from counts. Prefer a failing repository check, type or invariant to more instructions. If there's no case for an instruction, report that and stop before trials. Once a hidden family is assigned, even an interruption retires it from blind comparisons.

Check authorization, exact IDs, effort, frozen inputs and isolation. Use [Replay and Score](SKILL.md#replay) with `snapshots.git` as source, **only** the assigned base and candidate in each scratch copy. Never expose the store. Start in a fresh context. Freeze the draft before reading any keys or hidden cases. No fallback, extra model calls, behavior or workflow trials. One attempt per assigned case and variant, alternate order. Five paired snapshots cost ten attempts.

Save evidence and `report.md` in the returned directory. Close with `node "$gate" finish <run-id>` (directory basename). For a completed **compare**, append two five-character scores in reservation order, baseline then alternative: `1` for an evidenced catch or correctly approved control, `0` for a miss or false block, `?` for invalid or unresolved. Investigate unexpected findings separately.

Only `propose` permits a private rule proposal: five valid pairs, at least two held out, an extra hidden catch, no lost catches and all controls passed. Give counts, trade-off and small-sample uncertainty. Never apply changes, publish, open a PR, merge or edit setup or installed skills.

On missing access, model, isolation or incomplete work, report once and use `block` instead of `finish`. Both charge the full reservation for seven days from close. Other starts wait silently. After correcting the blocker use `node "$gate" resume` explicitly. If the user declines a blocked comparison, `resume --forget-baseline` drops only the old baseline, not the budget. After interruption verify no worker remains, then block the active ID in `ledger.json` before resuming. Never discard an active reservation.
