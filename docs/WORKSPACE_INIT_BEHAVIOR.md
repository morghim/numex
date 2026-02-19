# Workspace Init Behavior

This document defines the parsing and execution behavior for workspace init commands.

## Config Option

Add `workspaceInitCommands` to the top-level `project.config` JSON. The value must be an
array of non-empty strings, each representing one command to run.

```json
{
  "name": "example-project",
  "repoUrl": "https://github.com/acme/example",
  "workspaceInitCommands": [
    "npm install",
    "npm run build",
    "python -m pip install -r requirements.txt"
  ]
}
```

Each entry is executed as a program + args (no shell). If you need multiple steps, use
separate array items instead of `&&` or `;`.

## Defaults

- Input must be an array of strings.
- Missing, non-array, or empty input results in a no-op and returns success.
- Whitespace-only strings are ignored.
- Default timeout is 10 minutes per command.

## Parsing and Validation

- Commands are tokenized into a program and args (no shell).
- Single and double quotes are supported for grouping.
- Invalid quoting results in the command being skipped.
- Shell operators are not allowed; commands containing `||`, `&&`, `;`, `<`, `>`, backticks, or `$(` are skipped.
- Skipped commands are treated as invalid input and reported.

## Sequencing

- Commands run sequentially in the order provided.
- Each command runs in the workspace root directory.
- The runner stops on the first execution failure or timeout.

## Timeout

- Timeout is enforced per command.
- A timeout produces an error log and the command sequence is aborted.

## Logging

- Log an info line when no commands are provided.
- Log an info line before running each command with index, cwd, and timeout.
- Log a success line after each command completes.
- Log warnings for skipped commands (invalid quoting or disallowed operators).
- Log errors for execution failures and timeouts.

## Failure Policy

- If a command fails or times out, execution stops and the runner returns `false`.
- If any commands are skipped as invalid, the runner completes remaining commands but returns `false`.
- If all commands execute successfully with no invalid entries, the runner returns `true`.

## Example Behavior

Given the following config:

```json
{
  "workspaceInitCommands": [
    "npm install",
    "npm run build",
    "node ./scripts/seed-data.js"
  ]
}
```

Expected behavior:

- Runs each command in order from the workspace root.
- Stops on the first failure or timeout and returns `false`.
- Logs skipped commands if any entry contains disallowed shell operators or invalid quoting.
