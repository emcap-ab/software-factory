# Decisions

The decisions behind the factory, newest first. Earlier designs (a workflow engine with a TypeScript core) are in git history before commit `90b5351`.

| Date | Decision | Why |
|---|---|---|
| 2026-12-04 | No task-graph layer inside the factory. The shape stays one line with at most one fan-out and fan-in. A layer that schedules many dependent tickets, each a factory run, would be a separate skill above the factory, tried first on a real epic. | For one change in one repository, review takes the time, not scheduling. A graph layer would bring back an engine to maintain. Across many tickets, dependencies and parallel runs start to matter. |
| 2026-12-04 | The orchestrator writes the acceptance criteria, turns vague wishes into concrete cases, and asks the user to confirm them before it builds. | Users are not all good at writing prompts. A criterion with no clear end made a test run hit the round cap; correcting it before the build costs one sentence. |
| 2026-12-03 | Large tasks may use up to four parallel builders under a short contract. Builders edit only their own files in their own checkout and do not commit; the orchestrator joins the parts one at a time. | Parallel work saves time, and the join keeps one order on the branch and one commit to review. |
| 2026-12-03 | A run is one line of checkpoints with one writer. Only the orchestrator commits; every other role reports back to it. | Every change has one place in one order, and every review refers to one exact commit. Nothing can change under a reviewer. |
| 2026-12-03 | Run in the background when the runtime can wake you. The user's session hears from the run only for a question or the final report. | Keeps the user's session clean. Test output and review rounds stay inside the run. |
| 2026-12-03 | Two levels at most. Builders, reviewer, advisor and helper start no agents. | Delegation cannot run away, and every report has one reader. |
| 2026-12-03 | Models are recommendations by role, asked for at the start of a run, and kept in one table in `SKILL.md`. | New models arrive often. A swap is one line and one test run. |
| 2026-12-03 | The skill holds only what is true in every repository. Repository facts go in that repository's `AGENTS.md`. Agents do not edit the skill during a run. | The factory must behave the same everywhere and must not collect one project's habits. |
| 2026-12-01 | The factory is a Markdown skill, not a system. | No engine to maintain, and any agent that reads skills can run it. |
| 2026-12-01 | Review is independent: a fresh session, preferably on another provider, in a throwaway checkout of the exact commit. | A model is likelier to miss its own family's mistakes, and a reviewer must not be able to touch the branch. |
| 2026-12-01 | Done needs evidence for the final commit. At most three review rounds, then the branch is handed over as not verified. | An agent's own summary is not evidence, and open-ended loops waste time. |
| 2026-11-29 | Each environment is separate, with its own install and logins. Nothing falls back from one to another. | No credentials, data or context may cross between environments. |
| 2026-11-29 | Agents run through the official CLIs under the user's own login. No credential proxy. | Provider terms forbid sharing or proxying subscription credentials. |
