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

/**
 * Execute shell command and return promise.
 * Only install-deps callers (agent-workspace, workspace-snapshot, build.activities) pass options.env (NODE_ENV=development); all other execCommand usages are unchanged and inherit process env.
 */
export async function execCommand(command: string, options?: { cwd?: string; env?: NodeJS.ProcessEnv }): Promise<{ stdout: string; stderr: string }> {
  const { exec } = await import('child_process');
  const { promisify } = await import('util');
  const execPromise = promisify(exec);
  
  return execPromise(command, options) as Promise<{ stdout: string; stderr: string }>;
}
