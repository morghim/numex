# Workspace Init Behavior

This document defines the parsing and execution behavior for workspace init commands.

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
