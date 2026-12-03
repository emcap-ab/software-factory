# Software factory

A way of working with coding agents, written as one Agent Skill. You give it a request. It returns a tested local branch that a reviewer in a separate session has checked against every acceptance criterion.

It works in Claude Code, Codex, OpenCode and T3 Code. There is no code to run or maintain.

## How a run works

A run is one line of six checkpoints. Only the orchestrator commits; every other role reports back to it. Large tasks can be split across parallel builders, whose parts are joined one at a time.

1. **Understand:** numbered acceptance criteria and the build and test commands.
2. **Plan:** a plan sized to the task.
3. **Build:** a commit where every command passes.
4. **Review:** a fresh reviewer, on another provider when possible, checks that exact commit.
5. **Fix:** at most three rounds, then the branch is handed over as not verified.
6. **Done:** a report with evidence. Nothing is pushed unless you ask.

The whole workflow is in [`skills/factory/SKILL.md`](skills/factory/SKILL.md). Each role has its own file in [`skills/factory/roles/`](skills/factory/roles/).

## Install

From the root of this clone:

```sh
mkdir -p ~/.claude/skills ~/.agents/skills
ln -s "$PWD/skills/factory" ~/.claude/skills/factory   # Claude Code, OpenCode
ln -s "$PWD/skills/factory" ~/.agents/skills/factory   # Codex, OpenCode
```

T3 Code runs Claude Code and Codex, so it finds the skill in the same places.

## Use

```
/factory Add CSV export to the orders page. Acceptance: exporting 3 orders gives a file with a header and 3 rows.
```

In Codex, `$factory` also works. The run asks which reviewer, advisor and helper models to use, then works in the background where the runtime allows it. You hear from it when it needs an answer and when it is done.

A good request names concrete acceptance criteria with examples. A criterion with no clear end, such as "handle all characters", keeps the review going for no gain.

## Keeping the skill generic

Before you add a line to the skill, ask: is it true in an empty repository, in another language, on another forge, in every runtime? If not, it belongs in that repository's `AGENTS.md`. The installed skill is a symlink to this clone, so `git status` here shows any change. Test every change to the skill with one run in a scratch repository before you commit it.

## Security

The agents run as you, with your logins. Nothing is pushed, merged or deployed without your approval. Turn on the runtimes' own sandboxes as well: `"sandbox": { "enabled": true }` in Claude Code settings (needs bubblewrap and socat on Linux). The Codex reviewer already runs sandboxed in a throwaway checkout.

[`docs/decisions.md`](docs/decisions.md) lists the decisions behind this design.
