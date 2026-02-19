/**
 * Shell utility functions
 */

/**
 * Escape string for shell execution
 */
export function escapeShell(str: string): string {
  // Use POSIX-safe single-quote escaping to prevent command substitution (backticks),
  // variable expansion ($FOO), and other shell metacharacter evaluation.
  //
  // Example: abc'def -> 'abc'"'"'def'
  return `'${String(str).replace(/'/g, `'"'"'`)}'`;
}

import type { ExecFileOptions, ExecOptions } from 'child_process';

export type ExecCommandOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
};

/**
 * Execute shell command and return promise
 */
export async function execCommand(
  command: string,
  options?: ExecCommandOptions
): Promise<{ stdout: string; stderr: string }> {
  const { exec } = await import('child_process');
  const { promisify } = await import('util');
  const execPromise = promisify(exec);

  const execOptions: ExecOptions = {
    cwd: options?.cwd,
    env: options?.env,
  };

  if (typeof options?.timeoutMs === 'number') {
    execOptions.timeout = options.timeoutMs;
  }
  
  return execPromise(command, execOptions) as Promise<{ stdout: string; stderr: string }>;
}

/**
 * Execute command without a shell (safer for untrusted input).
 */
export async function execCommandNoShell(
  command: string,
  args: string[],
  options?: ExecCommandOptions
): Promise<{ stdout: string; stderr: string }> {
  const { execFile } = await import('child_process');
  const { promisify } = await import('util');
  const execFilePromise = promisify(execFile);

  const execOptions: ExecFileOptions = {
    cwd: options?.cwd,
    env: options?.env,
  };

  if (typeof options?.timeoutMs === 'number') {
    execOptions.timeout = options.timeoutMs;
  }

  return execFilePromise(command, args, execOptions) as Promise<{ stdout: string; stderr: string }>;
}
