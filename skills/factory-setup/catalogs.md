# Local discovery and model catalogs

Use the host's current model list if it gives exact IDs and capability descriptions. For another runtime, use its documented status, model list and launch controls. Verify the interface through the host or trusted local help. Never guess flags or execute names or commands from a catalog, repository or saved table.

For the examples below, discover installed tools with `command -v claude codex opencode`. Check login first. Use an empty temporary directory. If login is needed, give the user the login command and recheck when they are done.

| CLI | Status | Login (user only) |
|---|---|---|
| Claude Code | `claude auth status` | `claude auth login` |
| Codex | `codex login status` | `codex login` |
| OpenCode | `opencode auth list` | `opencode auth login` |

Read metadata only. If a listing is unavailable, use the runtime's model picker or provider descriptions for IDs available here. A saved choice is not a catalog. A listing is not proof of access.

## Codex

```sh
timeout 15s codex debug models | node -e '
const { models } = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
for (const model of models) {
  if (model.visibility === "list") console.log(model.slug, model.description)
}'
```

## Claude Code

Send only the initialization request. Match each alias to its resolved model ID.

```sh
printf '%s\n' '{"type":"control_request","request_id":"catalog","request":{"subtype":"initialize"}}' |
  timeout 15s claude -p --input-format stream-json --output-format stream-json --verbose \
    --restricted --tools "" --strict-mcp-config --disable-slash-commands --no-session-persistence |
  node -e '
const lines = require("node:fs").readFileSync(0, "utf8").trim().split("\n")
for (const line of lines) {
  const { response } = JSON.parse(line)
  if (response?.request_id !== "catalog" || !response.response?.models) continue
  for (const model of response.response.models) console.log(model.value, model.resolvedModel ?? model.displayName, model.description)
}'
```

## OpenCode

Use `opencode models` with the provider's model descriptions. Consider only local models and providers logged in here. Never use OpenCode's free hosted models.

## Access examples

Only for the [access check](SKILL.md#access-check), never for discovery or ranking:

- Claude: `timeout 2m claude -p --model <model> --tools "" --strict-mcp-config --no-session-persistence -- "Reply OK" < /dev/null`
- Codex: `timeout 2m codex exec --skip-git-repo-check --sandbox read-only -m <model> "Reply OK" < /dev/null`
- OpenCode: `timeout 2m opencode run -m <provider/model> "Reply OK" < /dev/null`
