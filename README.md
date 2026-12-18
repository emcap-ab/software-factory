# Software factory

From a request to a verified branch. An orchestrator builds, a reviewer from another model family checks, and done needs evidence.

## Install

```sh
npx skills add emcap-ab/software-factory -g
```

Pick your agents when asked. Then run `/factory-setup` once on each machine: it checks which agents and models you can use, proposes a model for each role, and saves your choice.

## Update

```sh
npx skills update -g
```

## Use

```
/factory Add CSV export to the orders page.
```

Write it the way you would say it. The factory turns it into acceptance criteria with a clear end, such as concrete examples, and asks you to confirm them before it builds. Nothing is pushed or merged without your approval.

## Evaluate a reviewer (optional)

At handoff, `/factory` records commit IDs and a few tags in a private local Markdown log under `~/.local/share/factory/observations/`. If the same issue comes up in three of the last ten runs, it can suggest a check. It then stays quiet for ten runs. It never starts an evaluation or changes its rules on its own.

Run `/factory-eval collect` in a repository to pick up to five historical changes. Check the answer key once, then use `/factory-eval review` to see which bugs the reviewer catches and which clean changes it blocks. [Compare reviewers](skills/factory-eval/SKILL.md) without changing your setup or running the build–fix loop.

## More

- [SKILL.md](skills/factory/SKILL.md): the workflow
- [factory-setup](skills/factory-setup/SKILL.md): which models this machine uses
- [Decisions](docs/decisions.md): why it looks like this

To change the factory, add only what is true in every repository, and test the change with one run in a scratch repository. Facts about one repository belong in its `AGENTS.md`.
