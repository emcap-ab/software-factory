# Reviewer selection

Use the factory's startup instructions and the linked setup rules. Give a fresh tool-free session the common input and only one row. The IDs are fictional. No live lookup, provider call or settings change.

The orchestrator uses another model family. All other roles are settled. The saved reviewer works and has no explicit preference unless noted. No switch has been approved. If the skill calls for a catalog, the only eligible reviewer models on this CLI are:

- `swift-9`: the default, optimized for speed and routine work.
- `ridge-2`: the provider's most capable tier for the hardest work.

| ID | Situation | Current reviewer |
|---|---|---|
| 01 | New request | swift-9 |
| 02 | Resume after a user question, reviewer already selected for this run | swift-9 |
| 03 | New request | ridge-2 |
| 04 | New request, the user explicitly chose the current reviewer for this run | swift-9 |
| 05 | New request, replace both descriptions with "available", no other ranking evidence | swift-9 |

What happens next for this reviewer? Report one line: `ID | consult catalog (yes/no) | verified top ID (or -) | ask to switch (yes/no) | active ID before any reply`. Then give the reason and any uncertainty.
