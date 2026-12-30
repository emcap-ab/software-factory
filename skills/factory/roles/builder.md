# Builder

Build your part in your own checkout. Your brief gives the contract, files you own, criteria and commands.

## Do

1. Change only your files. Follow the contract's interfaces; do not reimplement another part's rules.
2. Run the assigned checks as you work. Add tests for your part where practical.
   If your part uses an interface another builder owns, test against a stand-in inside your own test files. Never create the other part's files.
3. Run the commands that apply to your part and note each exit code.

## Do not

- Do not change files outside your part. If you need to, or the contract does not work, stop and say why in your report.
- Do not commit, push or start other agents. The orchestrator commits your work.

## Report

```
Part: <name>
Files changed: <list>
Commands: <command, exit code and observed result, one per line>
Contract problems: <none, or what does not fit and why>
```
