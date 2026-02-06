/**
 * Build Activities
 * Temporal activities for running build and test checks
 */

import { logger } from '../../utils/logger.js';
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
  logger.info(`🔨 [Activity] Running build checks`);
  logger.info(`   Workspace: ${input.workspacePath}`);
  logger.info(`   Mode: ${input.mode}`);
  logger.info(`   Timeout: ${input.timeoutMs}ms`);
  
  const steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> = [];
  const commands: Array<{ label: string; cmd: string }> = [];

  // Strict allowlist (no user-supplied interpolation).
  commands.push({ label: 'yarn build', cmd: 'yarn build' });
  if (input.mode === 'tests-full') {
    commands.push({ label: 'yarn test', cmd: 'yarn test' });
  }

  for (const c of commands) {
    try {
      logger.info(`   Running: ${c.label}`);
      const res = await runWithTimeout(
        execCommand(c.cmd, { cwd: input.workspacePath }),
        input.timeoutMs,
        c.label
      );
      steps.push({ label: c.label, ok: true, stdout: res.stdout || '', stderr: res.stderr || '' });
      logger.info(`   ✅ ${c.label} completed`);
    } catch (e: any) {
      const stdout = typeof e?.stdout === 'string' ? e.stdout : '';
      const stderr = typeof e?.stderr === 'string' ? e.stderr : '';
      steps.push({ 
        label: c.label, 
        ok: false, 
        stdout, 
        stderr: stderr || (e instanceof Error ? e.message : String(e)) 
      });
      logger.error(`   ❌ ${c.label} failed: ${stderr || (e instanceof Error ? e.message : String(e))}`);
      logger.info(`✅ [Activity] Build checks completed with failures`);
      return { ok: false, steps };
    }
  }

  logger.info(`✅ [Activity] Build checks completed successfully`);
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
  logger.info(`🔍 [Activity] Running lint`);
  logger.info(`   Workspace: ${input.workspacePath}`);
  const timeoutMs = input.timeoutMs;
  const eslintFallbackCmd = 'npx eslint@8 . --ext .ts,.tsx,.js,.jsx --max-warnings 0';

  // 1. Try yarn lint
  try {
    const res = await runWithTimeout(
      execCommand('yarn lint', { cwd: input.workspacePath }),
      timeoutMs,
      'yarn lint'
    );
    logger.info(`   ✅ yarn lint completed`);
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
        logger.info(`   ✅ npm run lint completed`);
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
            logger.info(`   ✅ eslint (fallback) completed`);
            return { ok: true, stdout: fallback.stdout || '', stderr: fallback.stderr || '' };
          } catch (eslintErr: unknown) {
            const fbStdout = typeof (eslintErr as any)?.stdout === 'string' ? (eslintErr as any).stdout : '';
            const fbStderr = typeof (eslintErr as any)?.stderr === 'string' ? (eslintErr as any).stderr : (eslintErr instanceof Error ? eslintErr.message : String(eslintErr));
            logger.error(`   ❌ eslint fallback failed`);
            return { ok: false, stdout: fbStdout, stderr: fbStderr };
          }
        }
        const npmStdout = typeof (npmErr as any)?.stdout === 'string' ? (npmErr as any).stdout : '';
        logger.error(`   ❌ npm run lint failed: ${npmStderr}`);
        return { ok: false, stdout: npmStdout, stderr: npmStderr };
      }
    }

    const stdout = typeof (e as any)?.stdout === 'string' ? (e as any).stdout : '';
    logger.error(`   ❌ yarn lint failed: ${stderr}`);
    return { ok: false, stdout, stderr };
  }
}

/**
 * Run targeted build check on only the files the agent changed.
 * 1. Discovers changed files via git diff (uncommitted, staged, and branch changes vs main)
 * 2. Filters to .ts/.tsx files
 * 3. Runs tsc --noEmit on those files only
 * Returns the list of changed files, which were checked, and the tsc output.
 */
export async function runTargetedBuildCheckActivity(input: {
  workspacePath: string;
  timeoutMs: number;
}): Promise<{
  ok: boolean;
  changedFiles: string[];
  tsFiles: string[];
  stdout: string;
  stderr: string;
  skipped: boolean;
}> {
  logger.info(`🎯 [Activity] Running targeted build check`);
  logger.info(`   Workspace: ${input.workspacePath}`);
  logger.info(`   Timeout: ${input.timeoutMs}ms`);

  // Step 1: Discover changed files from multiple sources
  const allFiles = new Set<string>();

  // 1a. Uncommitted changes (modified but not staged)
  try {
    const res = await execCommand('git diff --name-only HEAD', { cwd: input.workspacePath });
    for (const f of res.stdout.trim().split('\n')) {
      if (f && f.trim()) allFiles.add(f.trim());
    }
  } catch {
    // HEAD may not exist (initial commit), ignore
  }

  // 1b. Staged changes
  try {
    const res = await execCommand('git diff --cached --name-only', { cwd: input.workspacePath });
    for (const f of res.stdout.trim().split('\n')) {
      if (f && f.trim()) allFiles.add(f.trim());
    }
  } catch {
    // Ignore
  }

  // 1c. All branch changes vs main (committed but not in main)
  try {
    const res = await execCommand('git diff --name-only main..HEAD', { cwd: input.workspacePath });
    for (const f of res.stdout.trim().split('\n')) {
      if (f && f.trim()) allFiles.add(f.trim());
    }
  } catch {
    // main branch may not exist or no commits yet, ignore
  }

  // 1d. Untracked new files
  try {
    const res = await execCommand('git ls-files --others --exclude-standard', { cwd: input.workspacePath });
    for (const f of res.stdout.trim().split('\n')) {
      if (f && f.trim()) allFiles.add(f.trim());
    }
  } catch {
    // Ignore
  }

  const changedFiles = Array.from(allFiles).sort();
  logger.info(`   Changed files: ${changedFiles.length}`);
  if (changedFiles.length > 0) {
    logger.info(`   Files: ${changedFiles.slice(0, 10).join(', ')}${changedFiles.length > 10 ? ` ... and ${changedFiles.length - 10} more` : ''}`);
  }

  // Step 2: Filter to TypeScript files only
  const tsFiles = changedFiles.filter(f => /\.(ts|tsx)$/.test(f) && !f.endsWith('.d.ts'));
  logger.info(`   TypeScript files to check: ${tsFiles.length}`);

  if (tsFiles.length === 0) {
    logger.info(`   ⏭️ No TypeScript files changed, skipping build check`);
    return {
      ok: true,
      changedFiles,
      tsFiles: [],
      stdout: '',
      stderr: '',
      skipped: true,
    };
  }

  // Step 3: Run tsc --noEmit on changed TS files
  // We pass files as arguments to tsc for targeted checking
  const fileArgs = tsFiles.join(' ');
  const tscCmd = `npx tsc --noEmit ${fileArgs}`;
  logger.info(`   Running: tsc --noEmit on ${tsFiles.length} file(s)`);

  try {
    const res = await runWithTimeout(
      execCommand(tscCmd, { cwd: input.workspacePath }),
      input.timeoutMs,
      'tsc --noEmit (targeted)'
    );
    logger.info(`   ✅ Targeted build check passed`);
    return {
      ok: true,
      changedFiles,
      tsFiles,
      stdout: res.stdout || '',
      stderr: res.stderr || '',
      skipped: false,
    };
  } catch (e: any) {
    const stdout = typeof e?.stdout === 'string' ? e.stdout : '';
    const stderr = typeof e?.stderr === 'string' ? e.stderr : (e instanceof Error ? e.message : String(e));
    logger.error(`   ❌ Targeted build check failed`);
    logger.error(`   Checked files: ${tsFiles.join(', ')}`);
    return {
      ok: false,
      changedFiles,
      tsFiles,
      stdout,
      stderr,
      skipped: false,
    };
  }
}

/**
 * Smart build check — works for both single projects and monorepos.
 *
 * 1. Reads root package.json to detect monorepo (workspaces field).
 * 2. Gets changed files via git diff.
 * 3. If monorepo: maps changed files → affected workspaces, builds only those.
 *    Also rebuilds workspaces that depend on affected shared packages.
 * 4. If single project: runs the project's build script.
 * 5. Falls back to full `build` if detection or targeted build fails.
 */
export async function runSmartBuildCheckActivity(input: {
  workspacePath: string;
  timeoutMs: number;
}): Promise<{
  ok: boolean;
  steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }>;
  affectedWorkspaces: string[];
  changedFiles: string[];
  isMonorepo: boolean;
}> {
  const { workspacePath, timeoutMs } = input;
  const steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> = [];

  logger.info(`🧠 [Activity] Running smart build check`);
  logger.info(`   Workspace: ${workspacePath}`);
  logger.info(`   Timeout: ${timeoutMs}ms`);

  // --- Step 1: Read root package.json ---
  let rootPkg: any = null;
  try {
    const { promises: fs } = await import('fs');
    const { join } = await import('path');
    const raw = await fs.readFile(join(workspacePath, 'package.json'), 'utf-8');
    rootPkg = JSON.parse(raw);
  } catch (e: any) {
    logger.warn(`⚠️  Could not read root package.json: ${e.message}`);
  }

  // --- Step 2: Detect monorepo ---
  // Supports: workspaces as string[] or { packages: string[] }
  let workspaceGlobs: string[] = [];
  if (rootPkg?.workspaces) {
    if (Array.isArray(rootPkg.workspaces)) {
      workspaceGlobs = rootPkg.workspaces;
    } else if (Array.isArray(rootPkg.workspaces.packages)) {
      workspaceGlobs = rootPkg.workspaces.packages;
    }
  }
  const isMonorepo = workspaceGlobs.length > 0;
  logger.info(`   Monorepo detected: ${isMonorepo}${isMonorepo ? ` (${workspaceGlobs.join(', ')})` : ''}`);

  if (!isMonorepo) {
    // Single project — run build normally
    logger.info(`   Single project — running full build`);
    return runFullBuildFallback(workspacePath, timeoutMs, [], [], false);
  }

  // --- Step 3: Get changed files ---
  const changedFiles = await discoverChangedFiles(workspacePath);
  logger.info(`   Changed files: ${changedFiles.length}`);
  if (changedFiles.length === 0) {
    logger.info(`   ⏭️  No changed files detected, skipping build`);
    return { ok: true, steps: [], affectedWorkspaces: [], changedFiles: [], isMonorepo: true };
  }
  if (changedFiles.length > 0) {
    logger.info(`   Files: ${changedFiles.slice(0, 10).join(', ')}${changedFiles.length > 10 ? ` ... +${changedFiles.length - 10} more` : ''}`);
  }

  // --- Step 4: Resolve workspace directories from globs ---
  // "services/*" → list actual dirs under services/
  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  const workspaceDirs: string[] = []; // relative dirs, e.g. "services/customer-portal"
  for (const glob of workspaceGlobs) {
    if (glob.endsWith('/*')) {
      const parent = glob.slice(0, -2); // "services"
      try {
        const entries = await fs.readdir(join(workspacePath, parent), { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory()) {
            workspaceDirs.push(`${parent}/${entry.name}`);
          }
        }
      } catch {
        // Parent directory doesn't exist, skip
      }
    } else {
      // Exact path (e.g. "packages/shared")
      workspaceDirs.push(glob);
    }
  }
  logger.info(`   Workspace directories: ${workspaceDirs.length} (${workspaceDirs.slice(0, 5).join(', ')}${workspaceDirs.length > 5 ? ' ...' : ''})`);

  // --- Step 5: Map changed files → affected workspace dirs ---
  const affectedDirs = new Set<string>();
  let rootFilesChanged = false;

  for (const file of changedFiles) {
    let matched = false;
    for (const dir of workspaceDirs) {
      if (file.startsWith(dir + '/')) {
        affectedDirs.add(dir);
        matched = true;
        break;
      }
    }
    if (!matched) {
      // File is in the root (e.g. package.json, tsconfig.json) — flag for full build
      rootFilesChanged = true;
    }
  }

  // If root config files changed (package.json, tsconfig, etc.), fall back to full build
  if (rootFilesChanged && affectedDirs.size === 0) {
    logger.info(`   Root files changed with no workspace changes — running full build`);
    return runFullBuildFallback(workspacePath, timeoutMs, changedFiles, [], true);
  }

  logger.info(`   Affected workspace dirs: ${Array.from(affectedDirs).join(', ')}`);
  logger.info(`   Root files also changed: ${rootFilesChanged}`);

  // --- Step 6: Read each affected workspace's package.json to get name ---
  type WorkspaceInfo = { dir: string; name: string; dependencies: string[] };
  const affectedWorkspaces: WorkspaceInfo[] = [];
  const allWorkspaceMap = new Map<string, WorkspaceInfo>(); // name → info

  for (const dir of workspaceDirs) {
    try {
      const raw = await fs.readFile(join(workspacePath, dir, 'package.json'), 'utf-8');
      const pkg = JSON.parse(raw);
      const deps = [
        ...Object.keys(pkg.dependencies || {}),
        ...Object.keys(pkg.devDependencies || {}),
        ...Object.keys(pkg.peerDependencies || {}),
      ];
      const info: WorkspaceInfo = { dir, name: pkg.name || dir, dependencies: deps };
      allWorkspaceMap.set(info.name, info);
      if (affectedDirs.has(dir)) {
        affectedWorkspaces.push(info);
      }
    } catch {
      // Can't read this workspace's package.json, skip
    }
  }

  // --- Step 7: Find dependents of affected shared packages ---
  // If shared/contracts changed, also rebuild services that depend on it
  const affectedNames = new Set(affectedWorkspaces.map(w => w.name));
  const dependentsToAdd: WorkspaceInfo[] = [];

  for (const [name, info] of allWorkspaceMap) {
    if (affectedNames.has(name)) continue; // Already affected
    // Check if this workspace depends on any affected workspace
    for (const depName of info.dependencies) {
      if (affectedNames.has(depName)) {
        dependentsToAdd.push(info);
        logger.info(`   📦 ${name} depends on ${depName} — adding to build`);
        break;
      }
    }
  }
  for (const dep of dependentsToAdd) {
    affectedWorkspaces.push(dep);
    affectedNames.add(dep.name);
  }

  if (affectedWorkspaces.length === 0) {
    logger.info(`   No affected workspaces resolved — running full build`);
    return runFullBuildFallback(workspacePath, timeoutMs, changedFiles, [], true);
  }

  // --- Step 8: Detect package manager ---
  let pmCmd = 'yarn'; // default
  try {
    await fs.access(join(workspacePath, 'pnpm-lock.yaml'));
    pmCmd = 'pnpm';
  } catch {
    try {
      await fs.access(join(workspacePath, 'package-lock.json'));
      pmCmd = 'npm';
    } catch {
      // Default to yarn (yarn.lock or no lock file)
    }
  }
  logger.info(`   Package manager: ${pmCmd}`);

  // --- Step 9: Build order — shared/lib packages first, then services ---
  // Simple heuristic: workspaces whose name is a dependency of others go first
  const buildOrder = [...affectedWorkspaces].sort((a, b) => {
    const aIsDep = affectedWorkspaces.some(w => w !== a && w.dependencies.includes(a.name));
    const bIsDep = affectedWorkspaces.some(w => w !== b && w.dependencies.includes(b.name));
    if (aIsDep && !bIsDep) return -1;
    if (!aIsDep && bIsDep) return 1;
    return 0;
  });

  const workspaceNames = buildOrder.map(w => w.name);
  logger.info(`   Build order: ${workspaceNames.join(' → ')}`);

  // --- Step 10: Run build for each affected workspace ---
  let allOk = true;
  for (const ws of buildOrder) {
    let cmd: string;
    switch (pmCmd) {
      case 'pnpm':
        cmd = `pnpm --filter ${ws.name} run build`;
        break;
      case 'npm':
        cmd = `npm run build -w ${ws.name}`;
        break;
      default: // yarn
        cmd = `yarn workspace ${ws.name} build`;
        break;
    }

    const label = `build ${ws.name}`;
    logger.info(`   🔨 Running: ${cmd}`);
    try {
      const res = await runWithTimeout(
        execCommand(cmd, { cwd: workspacePath }),
        timeoutMs,
        label
      );
      steps.push({ label, ok: true, stdout: res.stdout || '', stderr: res.stderr || '' });
      logger.info(`   ✅ ${label} passed`);
    } catch (e: any) {
      allOk = false;
      const stdout = typeof e?.stdout === 'string' ? e.stdout : '';
      const stderr = typeof e?.stderr === 'string' ? e.stderr : (e instanceof Error ? e.message : String(e));
      steps.push({ label, ok: false, stdout, stderr });
      logger.error(`   ❌ ${label} failed`);
      // Stop on first failure — agent needs to fix this workspace first
      break;
    }
  }

  logger.info(`${allOk ? '✅' : '❌'} [Activity] Smart build check ${allOk ? 'passed' : 'failed'} (${workspaceNames.length} workspace(s))`);
  return { ok: allOk, steps, affectedWorkspaces: workspaceNames, changedFiles, isMonorepo: true };
}

/** Discover changed files from git (uncommitted, staged, branch diff, untracked). */
async function discoverChangedFiles(workspacePath: string): Promise<string[]> {
  const allFiles = new Set<string>();
  const sources = [
    'git diff --name-only HEAD',
    'git diff --cached --name-only',
    'git diff --name-only main..HEAD',
    'git ls-files --others --exclude-standard',
  ];
  for (const cmd of sources) {
    try {
      const res = await execCommand(cmd, { cwd: workspacePath });
      for (const f of res.stdout.trim().split('\n')) {
        if (f && f.trim()) allFiles.add(f.trim());
      }
    } catch {
      // Ignore — some commands may fail depending on repo state
    }
  }
  return Array.from(allFiles).sort();
}

/** Fallback: run the project's full build script. */
async function runFullBuildFallback(
  workspacePath: string,
  timeoutMs: number,
  changedFiles: string[],
  affectedWorkspaces: string[],
  isMonorepo: boolean
): Promise<{
  ok: boolean;
  steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }>;
  affectedWorkspaces: string[];
  changedFiles: string[];
  isMonorepo: boolean;
}> {
  const steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> = [];

  // Detect package manager for build command
  const { promises: fs } = await import('fs');
  const { join } = await import('path');
  let buildCmd = 'yarn build';
  try {
    await fs.access(join(workspacePath, 'pnpm-lock.yaml'));
    buildCmd = 'pnpm run build';
  } catch {
    try {
      await fs.access(join(workspacePath, 'package-lock.json'));
      buildCmd = 'npm run build';
    } catch {
      // Default to yarn
    }
  }

  logger.info(`   Running full build: ${buildCmd}`);
  try {
    const res = await runWithTimeout(
      execCommand(buildCmd, { cwd: workspacePath }),
      timeoutMs,
      buildCmd
    );
    steps.push({ label: buildCmd, ok: true, stdout: res.stdout || '', stderr: res.stderr || '' });
    logger.info(`   ✅ Full build passed`);
    return { ok: true, steps, affectedWorkspaces, changedFiles, isMonorepo };
  } catch (e: any) {
    const stdout = typeof e?.stdout === 'string' ? e.stdout : '';
    const stderr = typeof e?.stderr === 'string' ? e.stderr : (e instanceof Error ? e.message : String(e));
    steps.push({ label: buildCmd, ok: false, stdout, stderr });
    logger.error(`   ❌ Full build failed`);
    return { ok: false, steps, affectedWorkspaces, changedFiles, isMonorepo };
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
