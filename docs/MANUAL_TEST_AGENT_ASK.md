# Agent ask: documentation and manual test

**Date:** 2026-02-16

## Usage and help text

Ask the agent a question in the current workspace. The command builds context from codebase analysis and (unless `--no-kb`) optional knowledge-base/learned context, then calls the Cursor agent in `ask` mode and prints the response.

**Synopsis:**

```bash
yarn cli agent ask <question> [options]
# or: npm run cli -- agent ask <question> [options]
```

**Arguments:**

- `question` — The question to ask the agent (required; non-empty after trim).

**Options:**

- `--workspace <path>` — Workspace (project) path. If omitted, the CLI prompts to select a project interactively.
- `--no-kb` — Do not inject knowledge-base or learned context; only codebase context is used.
- `-h, --help` — Show help for the command.

**Examples:**

```bash
# Ask with explicit workspace
yarn cli agent ask "How do I run tests?" --workspace /path/to/project

# Ask without KB context
yarn cli agent ask "What does this function do?" --workspace . --no-kb

# In interactive mode (no --workspace): project selection is prompted
yarn cli agent ask "Summarize the README"
```

**Help:** Run `yarn cli agent ask --help` to print the same options and description in the terminal.

---

## Manual test scenarios

| Scenario | Command | Expected | Result |
|----------|--------|----------|--------|
| Empty question (with `--workspace`) | `yarn cli agent ask "" --workspace .` | Error "Question cannot be empty.", exit 1 | ✅ |
| Whitespace-only question | `yarn cli agent ask " " --workspace .` | Error "Question cannot be empty.", exit 1 | ✅ |
| Missing question | `yarn cli agent ask --workspace .` | Commander error "missing required argument 'question'", exit 1 | ✅ |
| Valid question with `--workspace` | `yarn cli agent ask "What is 2+2?" --workspace .` | Codebase analysis, agent invoked, response printed, exit 0 | ✅ |
| Valid question with `--workspace` and `--no-kb` | `yarn cli agent ask "What is 2+2?" --workspace . --no-kb` | Same; KB context skipped. Response printed, exit 0 | ✅ |

**Without `--workspace`:** In an interactive run, the CLI prompts for project selection via `selectProject()`. Not automated in this run.
