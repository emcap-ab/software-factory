# Software factory

From a request to a verified branch. An orchestrator builds, a reviewer from another model family checks, and done needs evidence.

## Install

Claude Code:

```sh
claude plugin install factory --marketplace emcap-ab/software-factory
```

Codex:

```sh
codex plugin marketplace add git@github.com:emcap-ab/software-factory.git
codex plugin add factory@software-factory
```

Other agents: link `skills/factory` into their skills folder.

Then ask your agent which skills it has. `factory` must be in the list.

## Use

```
Use the factory: add CSV export to the orders page.
Acceptance: exporting 3 orders gives a header and 3 rows.
```

Give acceptance criteria with a clear end, such as concrete examples. Nothing is pushed or merged without your approval.

## More

- [Guide](docs/guide.html): how to work this way
- [SKILL.md](skills/factory/SKILL.md): the workflow
- [Decisions](docs/decisions.md): why it looks like this

To change the factory, add only what is true in every repository, and test the change with one run in a scratch repository. Facts about one repository belong in its `AGENTS.md`.
