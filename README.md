# Software factory

From a request to a verified branch. An orchestrator builds, a reviewer from another model family checks, and done needs evidence.

## Install

```sh
npx skills add emcap-ab/software-factory -g
```

Pick your agents when asked. Then ask your agent which skills it has: `factory` must be in the list. Update with `npx skills update -g`: it fetches the latest main.

## Use

```
/factory Add CSV export to the orders page.
```

Write it the way you would say it. The factory turns it into acceptance criteria with a clear end, such as concrete examples, and asks you to confirm them before it builds. Nothing is pushed or merged without your approval.

## More

- [Guide](docs/guide.html): how to work this way
- [SKILL.md](skills/factory/SKILL.md): the workflow
- [Decisions](docs/decisions.md): why it looks like this

To change the factory, add only what is true in every repository, and test the change with one run in a scratch repository. Facts about one repository belong in its `AGENTS.md`.
