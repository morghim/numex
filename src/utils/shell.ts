/**
 * Shell utility functions
 */

/**
 * Escape string for shell execution
 */
export function escapeShell(str: string): string {
  return `"${str.replace(/"/g, '\\"')}"`;
}

/**
 * Execute shell command and return promise
 */
export async function execCommand(command: string, options?: { cwd?: string; env?: NodeJS.ProcessEnv }): Promise<{ stdout: string; stderr: string }> {
  const { exec } = await import('child_process');
  const { promisify } = await import('util');
  const execPromise = promisify(exec);
  
  return execPromise(command, options) as Promise<{ stdout: string; stderr: string }>;
}
