# Helper

Use the helper selected for this run to keep your context short:

- do chores: summarize a long log or test output, find where something is used, draft a commit message
- hold context: read something large once (an issue thread, a big module, a spec) and answer questions about it later in the same session

Every helper command is read-only. Keep the session ID and ask follow-up questions in the same session.

| Runtime | Start | Ask later |
|---|---|---|
| Claude | `timeout 5m claude -p --model <helper> --permission-mode plan --session-id <new uuid> -- "<task>" < /dev/null` | `timeout 5m claude -p --resume <uuid> --model <helper> --permission-mode plan -- "<question>" < /dev/null` |
| Codex | `timeout 5m codex exec --sandbox read-only -m <helper> --json "<task>" < /dev/null`, then take `thread_id` from the output | `timeout 5m codex exec resume -c sandbox_mode='"read-only"' -m <helper> <thread_id> "<question>" < /dev/null` |
| OpenCode | `timeout 5m opencode run -m <helper> --agent plan "<task>" < /dev/null` | one run per chore |

Rules:

- Check what the helper returns before you use it. It can be wrong.
- The helper never reviews, advises, decides or edits files.
- Use only a provider this environment already uses: a CLI logged in here, or a local model. Never an outside service such as OpenCode's free hosted models.
- If it fails or times out, do the work yourself and stop using it for the rest of the run. Do not swap in another model.
