# Manual test: agent ask

**Date:** 2026-02-16  
**Scope:** With/without `--workspace`, with `--no-kb`, invalid/empty question.

## Scenarios

| Scenario | Command | Expected | Result |
|----------|--------|----------|--------|
| Empty question (with `--workspace`) | `yarn cli agent ask "" --workspace .` | Error "Question cannot be empty.", exit 1 | ✅ |
| Whitespace-only question | `yarn cli agent ask " " --workspace .` | Error "Question cannot be empty.", exit 1 | ✅ |
| Missing question | `yarn cli agent ask --workspace .` | Commander error "missing required argument 'question'", exit 1 | ✅ |
| Valid question with `--workspace` | `yarn cli agent ask "What is 2+2?" --workspace .` | Codebase analysis, agent invoked, response printed, exit 0 | ✅ |
| Valid question with `--workspace` and `--no-kb` | `yarn cli agent ask "What is 2+2?" --workspace . --no-kb` | Same; KB context skipped. Response printed, exit 0 | ✅ |

**Without `--workspace`:** In an interactive run, the CLI prompts for project selection via `selectProject()`. Not automated in this run.
