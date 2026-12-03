# Software factory

A way of working for coding agents, written as one Agent Skill. You give it a request and it returns a tested local branch. A reviewer in a separate session, on another provider when one is available, has checked that branch against every acceptance criterion.

It works in Claude Code, Codex, OpenCode and T3 Code. Nothing runs as a service, and there is no code to maintain.

## How a run works

1. **Understand.** Turn the request into numbered acceptance criteria, and find the build and test commands in the repository's `AGENTS.md`.
2. **Plan.** Write a plan sized to the task.
3. **Implement.** Work on a `factory/<slug>` branch. Tests must pass before review.
4. **Review.** A separate session reviews the change from a short brief, in a throwaway checkout of the exact commit, so it cannot touch your branch. It runs the tests, checks each criterion with its own checks and reports findings.
5. **Fix and repeat.** The implementer fixes findings and a fresh reviewer looks again, for at most three rounds. Without approval after round three, the branch is handed over as not verified.
6. **Done.** The run is done only on evidence for the final commit: passing commands, an `APPROVE` from the reviewer and a `pass` for every criterion. Nothing is pushed unless you ask.

The user is involved only when a requirement is ambiguous, when three rounds end without approval, for sensitive changes (push, PR, merge, deploy, migrations, auth, CI, test configuration) and when a login is missing.

The whole workflow is in [`skills/factory/SKILL.md`](skills/factory/SKILL.md).

## Install

Clone this repository, then link the skill into each runtime you use:

```sh
mkdir -p ~/.claude/skills ~/.agents/skills
ln -s "$PWD/skills/factory" ~/.claude/skills/factory   # Claude Code, OpenCode
ln -s "$PWD/skills/factory" ~/.agents/skills/factory   # Codex, OpenCode
```

Run these from the clone's root, on the machine where the agents run. T3 Code runs Claude Code and Codex underneath, so it picks the skill up from the same places.

## Use

```
/factory Add CSV export to the orders page. Acceptance: ...
```

In any runtime you can also write "Use the factory skill to ...". In Codex, `$factory` works too.

## Environments

- **Work** has Claude and Codex. Claude implements and Codex reviews. When Codex is the implementer, Claude reviews.
- **Personal** has only Claude. A fresh Claude session reviews.

The skill never switches account or environment. A missing login is reported to the user.

## New repositories

Nothing to set up. On the first run in a repository without an `AGENTS.md`, the factory finds the build and test commands and adds an `AGENTS.md` as the branch's first commit. Keep that commit, and later runs read the file.

## Keeping the skill generic

The skill must work the same in every repository. Before you add a line to it, ask: is this true in an empty repository, in another language, on another forge, in every runtime? If not, it belongs in that repository's `AGENTS.md`.

- The skill tells agents not to edit it during a run. Lessons come back as suggestions in the report.
- The installed skill is a symlink to this clone, so any edit shows up in `git status` here. Check that it is clean after a run.
- Test a change to the skill with a run in a scratch repository before you commit it.

## Security

Turn on the runtimes' own sandboxes:

- Claude Code: `"sandbox": { "enabled": true }` in `~/.claude/settings.json`, or `/sandbox` in a session. On Linux it needs bubblewrap and socat.
- Codex: the reviewer runs with `--sandbox workspace-write` inside its throwaway checkout.

The agents run as you, with your logins. The factory's protection is procedural: nothing is pushed, merged or deployed without your approval. The sandboxes above limit what a command can reach.

## Decisions and research

- [`docs/adr/0015-markdown-only-factory.md`](docs/adr/0015-markdown-only-factory.md) explains why this is Markdown and not a system.
- [`docs/research/`](docs/research/) holds the discovery notes behind the design. Older ADRs are kept for history.
