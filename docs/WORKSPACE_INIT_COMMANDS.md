# Workspace Init Commands

Some repositories need custom commands after dependencies are installed (for example, rebuilding native modules).
You can define per-workspace init commands in `project.config` so the workspace setup runs them automatically.

## Config

`project.config` is a JSON string stored on the project. Add a top-level array of commands:

```json
{
  "workspaceInitCommands": [
    "npm rebuild better-sqlite3 --build-from-source",
    "npm run postinstall"
  ]
}
```

You can include this alongside other project settings in the same JSON payload.

## Behavior

- Commands run after dependency installation during agent workspace creation and snapshot creation.
- Snapshot creation includes temp snapshots and PR snapshots; snapshot rename does not re-run init commands.
- Commands run inside the snapshot worktree; any dependency mutations (lockfiles, node_modules, generated artifacts) stay in that snapshot and do not affect the base repo.
- Commands are executed sequentially in the workspace directory.
- Commands stop at the first failure; remaining commands are skipped.
- Each command uses a 10 minute timeout by default.
- Missing or malformed config results in no commands being run.
- Non-string entries and empty/whitespace-only strings are ignored.
- Failures are logged and the workspace creation continues.

## Notes

- Commands are executed without a shell; shell operators like `&&`, `||`, pipes, redirects, and command substitution are skipped.
- Quote paths with spaces. Backslashes inside quoted Windows paths are preserved (for example, `"C:\\Program Files\\Git\\bin\\bash" -lc "echo hi"`).
- Snapshot rename does not re-run init commands because it does not reinstall dependencies.
- Temp snapshot rename creates a new worktree and removes the old one, so uncommitted dependency changes from init commands are discarded.
