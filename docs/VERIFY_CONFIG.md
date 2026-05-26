# Per-workspace verify configuration

This document describes how to configure **how the app verifies “build not broken”** for a workspace during the agent-coordination workflow (e.g. after the agent makes changes). You can use a custom script, an agent with a custom prompt, or the default build + lint.

## Config source

- **File-first:** The app reads **`.opencode/project.json`** in the workspace root. If present and valid, it uses `automations` and `verify` from that file.
- **Fallback:** If the file is missing or invalid, config is read from the project’s `project.config` in the database.

So you can manage verify (and automations) entirely from the repo by committing `.opencode/project.json`.

## Verify config shape

In `.opencode/project.json` (or in `project.config` in the DB), use a top-level `verify` object:

```json
{
  "automations": { "verifyViaAgent": false },
  "verify": {
    "script": "./scripts/verify.sh",
    "agentPrompt": null
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `verify.script` | string (optional) | Path relative to workspace root (e.g. `./scripts/verify.sh`) or a command string (e.g. `pnpm run ci`). When set, the verify step runs this instead of static build/lint. On failure, the agent is asked to fix and the script is re-run (up to a max number of attempts). |
| `verify.agentPrompt` | string \| null (optional) | When **no** script is set and agent-based verify is used, this prompt is sent to the agent. If null or absent, the default verify prompt is used. |

## Verify flow (agent-coordination workflow)

At the start of the verify step, the workflow resolves verify config for the workspace, then:

1. **Script:** If `verify.script` is set and the activity is available, it runs that script/command in the workspace. Success → done. Failure → send errors to the agent, commit/push, retry (up to max attempts).
2. **Agent:** Else if `verifyViaAgent` is true or `verify.agentPrompt` is set, it runs **runVerifyViaAgentActivity** with `customPrompt: verify.agentPrompt` (or the default prompt if not set).
3. **Static:** Else it runs the built-in **runBuildChecksActivity** and **runLintActivity** (same as before).

So: **script first → then agent (with optional custom prompt) → then static build + lint.**

## CLI: workspace verify-init

Use the CLI to create or update `.opencode/project.json` with verify settings:

```bash
# Set a verify script (path or command)
npm run cli workspace verify-init --workspace ./workspaces/my-project --script ./scripts/verify.sh

# Or use a command
npm run cli workspace verify-init --script "pnpm run ci" --workspace ./workspaces/my-project

# Set a custom agent prompt (used when no script and agent verify is used)
npm run cli workspace verify-init --agent-prompt "Run tests and build; reply VERIFY_SUCCESS or VERIFY_FAILED." --workspace ./workspaces/my-project

# Detect suggested script from package.json (e.g. ci, verify, test)
npm run cli workspace verify-init --detect --workspace ./workspaces/my-project

# Use agent to analyze workspace and suggest verify.script + verify.agentPrompt (one session per run)
npm run cli workspace verify-init --agent --workspace ./workspaces/my-project

# Run the verify command; on failure ask "Start agent to fix?" (one session for the fix)
npm run cli workspace verify-init --run --workspace ./workspaces/my-project
```

- **`--workspace <path>`** — Workspace path (default: current dir or select from projects).
- **`--script <path-or-command>`** — Set `verify.script`.
- **`--agent-prompt "<text>"`** — Set `verify.agentPrompt` for agent fallback.
- **`--detect`** — Heuristic: look for scripts in root `package.json` and in `apps/package.json` (e.g. `ci`, `verify`, `build`, `test`) and suggest/write `verify.script`.
- **`--agent`** — Run the agent once to analyze the workspace and suggest `verify.script` and optionally `verify.agentPrompt`; writes the result to config. **One agent session per command** when this flag is used.
- **`--run`** — Run the configured verify command. If it fails, prompt: “Do you want to start the agent to fix it?” If yes, run the agent once to fix (one session), then re-run verify.
- **`--verify-timeout <ms>`** — Timeout in ms for verify run and for agent calls (default: 300000).

The command ensures `.opencode` exists, reads existing `.opencode/project.json` if present, merges in your options, and writes the file back. It does **not** sync to the database; file-first reading means workers use the file when present.

## Related docs

- [WEBHOOK_AUTOMATION.md](WEBHOOK_AUTOMATION.md) — Per-workspace config and automation flags (including the verify subsection).
- [QUICK_REFERENCE.md](QUICK_REFERENCE.md) — CLI command list including `workspace verify-init`.
