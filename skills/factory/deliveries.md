# One goal, several deliveries

Start the plan with the original base SHA, confirmed criteria, check of the complete user journey and review rounds used. For example, check the file downloaded by each button, not just the two exporters.

Use one line per delivery in the conversation and handoff:

```text
Delivery | needs (IDs and revisions) | owner and interface | criteria and check | result at SHA or blocker
```

1. Split by independently testable outcomes. Keep inseparable or cyclic work together. Give shared rules one owner. Plan in dependency order, not file order.
2. Start only work whose inputs passed. A blocker holds its dependents, not unrelated work. Use the normal builder limits for independent, disjoint work. You alone integrate one change at a time on the goal branch. Record the check result and exact commit for each checkpoint. A checkpoint is not approval to ship.
3. On resume and after changes, compare actual revisions with the plan. Preserve outside edits; ask before changing scope or base. Recheck changed deliveries, their consumers and downstream dependents in order. Keep local evidence only for unchanged inputs. If unsure, recheck.
4. For missing input use "When to ask". A pause is not a handoff. If still blocked, return the list and blocker as **not verified**, not a partial approval.
5. Run the normal checks and one independent review loop over the whole goal from the original base. Stop at three rounds, including resumes. No nested factory runs, per-part reviews or extra log entries.
