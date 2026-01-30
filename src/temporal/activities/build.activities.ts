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

function isMissingLintScript(stderr: string): boolean {
  return /missing script|Unknown script|Command ".*" not found/i.test(stderr);
}

function isYarnNotFound(stderr: string): boolean {
  return /yarn: command not found|yarn: not found|command not found/i.test(stderr);
}

/**
 * Run lint in the workspace: try yarn lint, then npm run lint, then eslint@8 fallback.
 * Returns ok, stdout, and stderr for posting to GitHub.
 */
export async function runLintActivity(input: {
  workspacePath: string;
  timeoutMs: number;
}): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  console.log(`🔍 [Activity] Running lint`);
  console.log(`   Workspace: ${input.workspacePath}`);
  const timeoutMs = input.timeoutMs;
  const eslintFallbackCmd = 'npx eslint@8 . --ext .ts,.tsx,.js,.jsx --max-warnings 0';

  // 1. Try yarn lint
  try {
    const res = await runWithTimeout(
      execCommand('yarn lint', { cwd: input.workspacePath }),
      timeoutMs,
      'yarn lint'
    );
    console.log(`   ✅ yarn lint completed`);
    return { ok: true, stdout: res.stdout || '', stderr: res.stderr || '' };
  } catch (e: unknown) {
    const stderr = typeof (e as any)?.stderr === 'string' ? (e as any).stderr : (e instanceof Error ? e.message : String(e));
    const tryNpm = isMissingLintScript(stderr) || isYarnNotFound(stderr);

    if (tryNpm) {
      // 2. Try npm run lint (npm-only or no lint script)
      try {
        const res = await runWithTimeout(
          execCommand('npm run lint', { cwd: input.workspacePath }),
          timeoutMs,
          'npm run lint'
        );
        console.log(`   ✅ npm run lint completed`);
        return { ok: true, stdout: res.stdout || '', stderr: res.stderr || '' };
      } catch (npmErr: unknown) {
        const npmStderr = typeof (npmErr as any)?.stderr === 'string' ? (npmErr as any).stderr : (npmErr instanceof Error ? npmErr.message : String(npmErr));
        if (isMissingLintScript(npmStderr)) {
          // 3. Fallback: eslint@8 (works with no config or .eslintrc)
          try {
            const fallback = await runWithTimeout(
              execCommand(eslintFallbackCmd, { cwd: input.workspacePath }),
              timeoutMs,
              'eslint'
            );
            console.log(`   ✅ eslint (fallback) completed`);
            return { ok: true, stdout: fallback.stdout || '', stderr: fallback.stderr || '' };
          } catch (eslintErr: unknown) {
            const fbStdout = typeof (eslintErr as any)?.stdout === 'string' ? (eslintErr as any).stdout : '';
            const fbStderr = typeof (eslintErr as any)?.stderr === 'string' ? (eslintErr as any).stderr : (eslintErr instanceof Error ? eslintErr.message : String(eslintErr));
            console.error(`   ❌ eslint fallback failed`);
            return { ok: false, stdout: fbStdout, stderr: fbStderr };
          }
        }
        const npmStdout = typeof (npmErr as any)?.stdout === 'string' ? (npmErr as any).stdout : '';
        console.error(`   ❌ npm run lint failed: ${npmStderr}`);
        return { ok: false, stdout: npmStdout, stderr: npmStderr };
      }
    }

    const stdout = typeof (e as any)?.stdout === 'string' ? (e as any).stdout : '';
    console.error(`   ❌ yarn lint failed: ${stderr}`);
    return { ok: false, stdout, stderr };
  }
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
