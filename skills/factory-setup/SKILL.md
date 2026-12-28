---
name: factory-setup
description: Use for /factory-setup or a missing factory setup. Recommend the strongest available models by role, test access and save confirmed choices. Also provides the ranking and access checks for /factory.
---

# Factory setup

Run setup once per machine and again to change saved choices. A saved model is an approved choice, not a ranking.

## Recommended models

Read the current [model catalogs](catalogs.md) on this machine, within the user's access and runtime restrictions. Do this even if every saved model still works. Ranking alone makes no test calls and writes nothing.

Recommend the most capable tier for the hardest work, then the newest generation **within that tier**. Use the provider's capability descriptions, not list order, favorites, defaults, speed, price, effort or version numbers across tiers. Prefer the current provider among equally strong options. If the catalog is incomplete or unclear, say what you could verify and show the candidates rather than guessing.

| Role | Recommend |
|---|---|
| Orchestrator and builders | The top model on the CLI running `/factory`. Builders follow the actual orchestrator. Use high effort where supported. |
| Reviewer | The top model from a different family: Codex for Claude, Claude for Codex, or another family through OpenCode. A different CLI alone does not count. |
| Advisor and helper (optional) | A top-tier model each. Only favor a cheaper or faster model if the user asks. |

Only if no other family passes, offer the strongest same-family reviewer in a fresh session. Mark this weaker check in the notes.

## Access check

Test each new CLI and model pair once, not once per role. Use an empty temporary directory. A model passes only if the call succeeds and the reply is `OK`.

- Claude: `timeout 2m claude -p --model <model> --tools "" --strict-mcp-config --no-session-persistence -- "Reply OK" < /dev/null`
- Codex: `timeout 2m codex exec --skip-git-repo-check --sandbox read-only -m <model> "Reply OK" < /dev/null`
- OpenCode: `timeout 2m opencode run -m <provider/model> "Reply OK" < /dev/null`. Use only providers logged in here. Never use OpenCode's free hosted models.

## Steps

1. Find the CLIs: `command -v claude codex opencode`.
2. Check that each one is logged in with its own status command: `claude auth status`, `codex login status`, `opencode auth list`. Never read credential files, and never log in for the user. If a CLI is installed but logged out, give the user its login command (`claude auth login`, `codex login`, `opencode auth login`) and check again when they say it is done.
3. Use **Recommended models** above, then run the **Access check** for each distinct proposal. If it fails, report why and test the next strongest eligible choice.
4. Fill each role with the first choice that passed, else the next one. Add a reviewer row for each orchestrator that is available here, so a run from Claude Code and a run from Codex each get a reviewer from the other family.
5. Show the recommended orchestrator, the proposed table, changes from saved choices and any failed checks. Ask the user to confirm or change it. Test any new choice before saving. In a background run, end with `Needs you:` and the table.
6. Write only confirmed choices to `~/.config/factory/setup.md`, creating the folder if needed. Use exact model IDs, not moving aliases. The orchestrator is chosen in the user's session, not in this file.

```
# Factory setup

Checked: <YYYY-MM-DD>

| Role | When the orchestrator is | CLI | Model |
|---|---|---|---|
| Reviewer | Claude Code | <cli> | <model-id> |
| Reviewer | Codex | <cli> | <model-id> |
| Advisor | any | <cli> | <model-id> |
| Helper | any | <cli> | <model-id> |

Notes: <explicit role preferences, same-family reviewer, missing logins>
```

## Rules

- The file holds model choices only. Never write secrets, account names or email addresses to it.
- The setup belongs to this machine. Do not copy it to another machine or environment.
- Do not change the factory skill. Suggest changes to the recommendations to the user instead.
