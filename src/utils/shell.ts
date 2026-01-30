/**
 * Shell utility functions for safe command construction and execution.
 */

/**
 * Escape a string for safe use inside shell commands.
 * Uses POSIX single-quote escaping so the value is treated as literal:
 * no command substitution (backticks), variable expansion ($FOO), or
 * other metacharacter evaluation.
 *
 * @param str - Value to escape (will be stringified)
 * @returns Single-quoted string safe to concatenate into a shell command
 * @example
 * escapeShell("it's") // => 'it'"'"'s'
 * escapeShell('$HOME') // => '$HOME' (literal, not expanded)
 */
export function escapeShell(str: string): string {
  // Example: abc'def -> 'abc'"'"'def'
  return `'${String(str).replace(/'/g, `'\"'\"'`)}'`;
}

export interface ExecCommandOptions {
  /** Working directory for the command */
  cwd?: string;
  /** Environment variables (merged with process.env when provided) */
  env?: NodeJS.ProcessEnv;
}

export interface ExecCommandResult {
  stdout: string;
  stderr: string;
}

/**
 * Execute a shell command and return its stdout and stderr.
 * Uses Node's child_process.exec under the hood (shell: true).
 *
 * @param command - Full shell command string
 * @param options - Optional cwd and env
 * @returns Promise resolving to { stdout, stderr } on success
 * @throws On non-zero exit; the error may have .stdout, .stderr, .code (exit code)
 */
export async function execCommand(
  command: string,
  options?: ExecCommandOptions
): Promise<ExecCommandResult> {
  const { exec } = await import('child_process');
  const { promisify } = await import('util');
  const execPromise = promisify(exec);
  return execPromise(command, options) as Promise<ExecCommandResult>;
}
