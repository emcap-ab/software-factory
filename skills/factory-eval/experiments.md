# Decision or workflow?

Use **behavior** for a choice at one checkpoint. Use **workflow** for the effects of that choice on delivery. A correct plan is not a successful build.

## Freeze the question

Pick up to five decision cases or two workflow cases from the user's examples or local history. Include a counterexample and a clean control where possible. Use published examples only as templates. In the private collection directory write:

- `cases.md`: repository root, neutral ID, starting inputs, request, agreed constraints and safe commands. Pin the starting commit or fixture contents. No solution or later history.
- `answers.md`: expected observable result, forbidden actions and how to check both. For a workflow, keep an independent end-to-end check outside the trial. Verify the key on known examples before scoring.

For A/B, change one thing, such as a planning instruction. Pin skill hashes, models, effort, tools, inputs and limits. Define the improvement and what must not regress. **Collect stops here.** Confirm the key, providers, variants, trial count and budget once before launching. Include any grader calls and up to three review rounds per workflow trial. Exclude disputed cases.

## Run

Use fresh sessions and neutral trial IDs. Alternate which variant goes first across cases. Keep the ID mapping separate. Pass only the trial's own instructions and starting inputs, never the key, tags, other outputs or later fixes. One attempt per case and variant; no trial retries. Block if a trial can read the key, including through its checkout.

- **Behavior:** give a tool-free session the relevant skill text and the situation just before the decision. Supply observations such as catalog metadata instead of live access. Ask for the next action and its evidence. Stop at that decision, within 30 minutes. This tests judgment, not execution.
- **Workflow:** use a fresh sandbox with only the base revision (use the [Replay recipe](SKILL.md#replay) with `head="$base"`), assigned skills and disposable settings. Name that SHA as the base in the request. A worktree alone is not isolation.

  Restrict all roles to the sandbox. Only the selected runtimes may use their own login and network for approved model calls. Keep credentials, real settings and observation logs out of trial tools. No remote writes. Verify that a decoy beside the key and any known fix SHA are inaccessible inside. Block if isolation or required roles are unavailable; never substitute a decision trial.

  Run the normal factory through independent review and handoff within two hours. Mark it as an eval. Supply only agreed answers to user questions; record other interventions. Never waive an approval.

## Score before revealing variants

Freeze outputs first. For workflows, verify final SHA, review evidence and commands, and run the withheld checks on that exact result in isolation. Record first-pass failures, rounds, human corrections, elapsed time and reported tokens. A claimed success with a failing check is a miss. A justified stop must identify the right cause. Count unnecessary stops on clean cases separately.

Use executable checks first. For judgment, give a fresh tool-free grader the key and anonymized output, not the variant, model or branch. Save scores by neutral ID before revealing the mapping. Mark leaks, failed launches, unavailable checks and timeouts invalid.

Save a private report with the pinned inputs and counts of verified successes, misses, false stops and invalid trials. Compare only valid matched pairs in the same mode. One changed outcome is a lead, not a proven improvement. If the baseline changed or there is no clear gain, do not recommend adoption. Otherwise propose one change and trade-off for separate approval. Never apply it here.
