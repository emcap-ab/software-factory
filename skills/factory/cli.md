# CLI examples

Only for a selected CLI. Use the role, model, permissions and checkout from the run. Replace placeholders with safely quoted arguments. Redirect stdin from `/dev/null` when passing a brief as an argument.

## Background

```
timeout 2h claude -p --model <orchestrator-model> --effort high --session-id <new uuid> --permission-mode acceptEdits --allowedTools Bash Read Edit Write Skill --add-dir <this skill's folder> --add-dir ~/.config/factory -- "/factory <request>. You run in the background. Models already selected: <roles, runtimes and exact IDs>." < /dev/null > <tmp>/factory-<uuid>.md
```

For a reply, replace `--session-id <new uuid>` with `--resume <uuid>` and the prompt with `Answer: <answer>`.

## Builder

```
cd <tmp>/build-<part> && timeout 45m claude -p --model <your model> --effort high --permission-mode acceptEdits --allowedTools Bash Read Edit Write --add-dir <this skill's folder> -- "<brief>" < /dev/null > <tmp>/build-<part>.md
```

## Reviewer

- Codex: `timeout 30m codex exec -C <tmp>/review-<n> --sandbox workspace-write -m <reviewer> -c model_reasoning_effort="high" -o <tmp>/review-<n>.md "<brief>" < /dev/null`
- Claude: `cd <tmp>/review-<n> && timeout 30m claude -p --model <reviewer> --effort high --permission-mode acceptEdits --allowedTools Bash --add-dir <this skill's folder> -- "<brief>" < /dev/null > <tmp>/review-<n>.md`
- OpenCode: `cd <tmp>/review-<n> && timeout 30m opencode run -m <reviewer> "<brief>" < /dev/null > <tmp>/review-<n>.md`

## Advisor

- Claude: `timeout 15m claude -p --model <advisor> --effort high --permission-mode plan -- "<question>" < /dev/null`
- Codex: `timeout 15m codex exec --sandbox read-only -m <advisor> -c model_reasoning_effort="high" "<question>" < /dev/null`
- OpenCode: `timeout 15m opencode run -m <advisor> --agent plan "<question>" < /dev/null`

## Helper

| Runtime | Start | Ask later |
|---|---|---|
| Claude | `timeout 5m claude -p --model <helper> --permission-mode plan --session-id <new uuid> -- "<task>" < /dev/null` | `timeout 5m claude -p --resume <uuid> --model <helper> --permission-mode plan -- "<question>" < /dev/null` |
| Codex | `timeout 5m codex exec --sandbox read-only -m <helper> --json "<task>" < /dev/null`, then take `thread_id` from the output | `timeout 5m codex exec resume -c sandbox_mode='"read-only"' -m <helper> <thread_id> "<question>" < /dev/null` |
| OpenCode | `timeout 5m opencode run -m <helper> --agent plan "<task>" < /dev/null` | one run per chore |
