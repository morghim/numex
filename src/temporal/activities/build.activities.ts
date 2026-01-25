/**
 * Build Activities
 * Temporal activities for running build and test checks
 */

import { execCommand } from '../../utils/shell.js';

/**
 * Run allowlisted build checks
 * Executes build and test commands with timeout handling
 */
export async function runBuildChecksActivity(input: {
  workspacePath: string;
  mode: 'check' | 'tests-default' | 'tests-full';
  timeoutMs: number;
}): Promise<{ ok: boolean; steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> }> {
  console.log(`🔨 [Activity] Running build checks`);
  console.log(`   Workspace: ${input.workspacePath}`);
  console.log(`   Mode: ${input.mode}`);
  console.log(`   Timeout: ${input.timeoutMs}ms`);
  
  const steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> = [];
  const commands: Array<{ label: string; cmd: string }> = [];

  // Strict allowlist (no user-supplied interpolation).
  commands.push({ label: 'yarn build', cmd: 'yarn build' });
  if (input.mode === 'tests-full') {
    commands.push({ label: 'yarn test', cmd: 'yarn test' });
  }

  for (const c of commands) {
    try {
      console.log(`   Running: ${c.label}`);
      const res = await runWithTimeout(
        execCommand(c.cmd, { cwd: input.workspacePath }),
        input.timeoutMs,
        c.label
      );
      steps.push({ label: c.label, ok: true, stdout: res.stdout || '', stderr: res.stderr || '' });
      console.log(`   ✅ ${c.label} completed`);
    } catch (e: any) {
      const stdout = typeof e?.stdout === 'string' ? e.stdout : '';
      const stderr = typeof e?.stderr === 'string' ? e.stderr : '';
      steps.push({ 
        label: c.label, 
        ok: false, 
        stdout, 
        stderr: stderr || (e instanceof Error ? e.message : String(e)) 
      });
      console.error(`   ❌ ${c.label} failed: ${stderr || (e instanceof Error ? e.message : String(e))}`);
      console.log(`✅ [Activity] Build checks completed with failures`);
      return { ok: false, steps };
    }
  }

  console.log(`✅ [Activity] Build checks completed successfully`);
  return { ok: true, steps };
}

/**
 * Helper function to run promise with timeout
 */
async function runWithTimeout<T>(p: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let t: NodeJS.Timeout | null = null;
  try {
    return await Promise.race([
      p,
      new Promise<T>((_, reject) => {
        t = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (t) clearTimeout(t);
  }
}
