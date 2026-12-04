---
name: factory-setup
description: Use when the user types /factory-setup, or when /factory finds no setup file. Checks which coding-agent CLIs and models this machine can use, proposes a model for each factory role, and saves the confirmed choice to ~/.config/factory/setup.md.
---

# Factory setup

Run this once on each machine, and again when the user gets or loses access to a CLI or a model. The factory reads the result at the start of every run.

## Recommended models

Change them here when better models arrive.

| Role | First choice | If it is not available |
|---|---|---|
| Orchestrator and builders | The agent the user runs `/factory` in: `claude-opus-5-5` on Claude Code, `gpt-6.2-sol` on Codex, both at effort `high` | — |
| Reviewer | Another model family than the orchestrator: `gpt-6.2-sol` via Codex when the orchestrator is Claude, `claude-fable-5-2` via Claude Code when it is Codex | Another family through OpenCode. Otherwise the strongest model of the same family, in a new session. |
| Advisor | `claude-fable-5-2` | The strongest model that passed |
| Helper | `claude-haiku-5-5`, `gpt-6-luna` or a local model | None |

A reviewer from the same family is a weaker check, because a model tends to miss its own family's mistakes. Allow it only when no other family passed, and record it in the notes.

## Steps

1. Find the CLIs: `command -v claude codex opencode`.
2. Check that each one is logged in with its own status command: `claude auth status`, `codex login status`, `opencode auth list`. Never read credential files, and never log in for the user. If a CLI is installed but logged out, give the user its login command (`claude auth login`, `codex login`, `opencode auth login`) and check again when they say it is done.
3. Test the first choice for each role with one short call. Test the next option only for a role whose first choice failed. A model passes only when the reply contains `OK`.
   - Claude: `timeout 2m claude -p --model <model> -- "Reply OK" < /dev/null`
   - Codex: `timeout 2m codex exec --skip-git-repo-check --sandbox read-only -m <model> "Reply OK" < /dev/null`
   - OpenCode: list the models with `opencode models`, then `timeout 2m opencode run -m <provider/model> "Reply OK" < /dev/null`. Use only providers logged in here. Never use OpenCode's free hosted models.
4. Fill each role with the first choice that passed, else the next one. Add a reviewer row for each orchestrator that is available here, so a run from Claude Code and a run from Codex each get a reviewer from the other family.
5. Show the user the proposed table, which checks failed and why, and how to get the recommended setup if something is missing. Ask them to confirm it or change it. In a background run, end with `Needs you:` and the table.
6. Write the confirmed table to `~/.config/factory/setup.md`, creating the folder if needed. Use the format below.

```
# Factory setup

Checked: <YYYY-MM-DD>

| Role | When the orchestrator is | CLI | Model |
|---|---|---|---|
| Reviewer | Claude Code | codex | gpt-6.2-sol |
| Reviewer | Codex | claude | claude-fable-5-2 |
| Advisor | any | claude | claude-fable-5-2 |
| Helper | any | claude | claude-haiku-5-5 |

Notes: <same-family reviewer, missing logins, anything else the user should know>
```

## Rules

- The file holds model choices only. Never write secrets, account names or email addresses to it.
- The setup belongs to this machine. Do not copy it to another machine or environment.
- Do not change the factory skill. Suggest changes to the recommendations to the user instead.
