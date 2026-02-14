/**
 * Build Activities
 * Temporal activities for running build and test checks.
 *
 * Supports:
 *  - Workspace ecosystem detection (Node, Python, Go, Rust, Makefile) via detectEcosystems
 *  - Automatic package manager detection (yarn / pnpm / npm) for Node
 *  - package.json script introspection (skips missing scripts)
 *  - Monorepo-aware targeted build checks
 *  - Makefile fallback for non-Node projects
 *  - Python: pip/poetry + pytest; Go: go build/test; Rust: cargo build/test
 */

import { logger } from '../../utils/logger.js';
import { execCommand } from '../../utils/shell.js';
import {
  detectEcosystems,
  type EcosystemType,
  type EcosystemInfo,
} from '../../services/workspace-ecosystem.detector.js';

// ─── Shared Helpers ──────────────────────────────────────────────────────────

interface ProjectInfo {
  /** 'yarn' | 'pnpm' | 'npm' | 'make' | 'unknown' */
  pm: string;
  /** Available scripts from package.json (empty for non-Node) */
  scripts: Record<string, string>;
  /** Whether this is a monorepo (has workspaces field) */
  isMonorepo: boolean;
  /** Workspace globs from package.json (e.g. ["services/*", "shared/*"]) */
  workspaceGlobs: string[];
  /** Whether a Makefile exists */
  hasMakefile: boolean;
}

/**
 * Detect project type, package manager, and available scripts.
 * Also enables Corepack when the project declares a packageManager field.
 */
async function detectProject(workspacePath: string): Promise<ProjectInfo> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  const info: ProjectInfo = {
    pm: 'unknown',
    scripts: {},
    isMonorepo: false,
    workspaceGlobs: [],
    hasMakefile: false,
  };

  // Check for Makefile
  try {
    await fs.access(join(workspacePath, 'Makefile'));
    info.hasMakefile = true;
  } catch { /* no Makefile */ }

  // Check for package.json
  let rootPkg: any = null;
  try {
    const raw = await fs.readFile(join(workspacePath, 'package.json'), 'utf-8');
    rootPkg = JSON.parse(raw);
    info.scripts = rootPkg.scripts || {};
  } catch {
    // No package.json — might be a non-Node project
    if (info.hasMakefile) info.pm = 'make';
    return info;
  }

  // Enable Corepack if packageManager field is present (e.g. yarn@4.x)
  // This must happen before any yarn/pnpm commands are run.
  if (rootPkg?.packageManager && typeof rootPkg.packageManager === 'string') {
    await enableCorepackIfNeeded(workspacePath);
  }

  // Detect package manager from lock files
  try {
    await fs.access(join(workspacePath, 'pnpm-lock.yaml'));
    info.pm = 'pnpm';
  } catch {
    try {
      await fs.access(join(workspacePath, 'package-lock.json'));
      info.pm = 'npm';
    } catch {
      info.pm = 'yarn'; // default for Node projects
    }
  }

  // Detect monorepo
  if (rootPkg?.workspaces) {
    if (Array.isArray(rootPkg.workspaces)) {
      info.workspaceGlobs = rootPkg.workspaces;
    } else if (Array.isArray(rootPkg.workspaces?.packages)) {
      info.workspaceGlobs = rootPkg.workspaces.packages;
    }
    info.isMonorepo = info.workspaceGlobs.length > 0;
  }

  return info;
}

/** Build the correct command for a given script and package manager. */
function buildCmd(pm: string, script: string): string {
  switch (pm) {
    case 'pnpm': return `pnpm run ${script}`;
    case 'npm':  return `npm run ${script}`;
    case 'make': return `make ${script}`;
    default:     return `yarn ${script}`;
  }
}

/**
 * Return build/test commands for Python, Go, or Rust (Issue #83).
 * Ecosystem selection is driven by workspace detector result.
 */
function getCommandsForEcosystem(
  primary: EcosystemType,
  mode: 'check' | 'tests-default' | 'tests-full',
  ecosystems: EcosystemInfo[]
): Array<{ label: string; cmd: string }> {
  const commands: Array<{ label: string; cmd: string }> = [];

  if (primary === 'python') {
    const pyInfo = ecosystems.find((e) => e.type === 'python');
    const tool = pyInfo?.tool ?? 'pip';
    if (tool === 'poetry') {
      commands.push({ label: 'poetry install', cmd: 'poetry install' });
      if (mode === 'tests-default' || mode === 'tests-full') {
        commands.push({ label: 'poetry run pytest', cmd: 'poetry run pytest' });
      }
    } else if (tool === 'pipenv') {
      commands.push({ label: 'pipenv install', cmd: 'pipenv install' });
      if (mode === 'tests-default' || mode === 'tests-full') {
        commands.push({ label: 'pipenv run pytest', cmd: 'pipenv run pytest' });
      }
    } else {
      commands.push({
        label: 'pip install',
        cmd: 'pip install -r requirements.txt',
      });
      if (mode === 'tests-default' || mode === 'tests-full') {
        commands.push({ label: 'pytest', cmd: 'python -m pytest' });
      }
    }
    return commands;
  }

  if (primary === 'go') {
    commands.push({ label: 'go build', cmd: 'go build ./...' });
    if (mode === 'tests-default' || mode === 'tests-full') {
      commands.push({ label: 'go test', cmd: 'go test ./...' });
    }
    return commands;
  }

  if (primary === 'rust') {
    commands.push({ label: 'cargo build', cmd: 'cargo build' });
    if (mode === 'tests-default' || mode === 'tests-full') {
      commands.push({ label: 'cargo test', cmd: 'cargo test' });
    }
    return commands;
  }

  return commands;
}

/**
 * Enable Corepack when package.json declares a packageManager field (e.g. "yarn@4.6.0").
 * This ensures the correct package manager version is used instead of the global one.
 */
async function enableCorepackIfNeeded(workspacePath: string): Promise<void> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');
  try {
    const pkgRaw = await fs.readFile(join(workspacePath, 'package.json'), 'utf-8');
    const pkg = JSON.parse(pkgRaw);
    if (pkg.packageManager && typeof pkg.packageManager === 'string') {
      logger.info(`   🔧 packageManager field detected: ${pkg.packageManager} — enabling Corepack`);
      try {
        await execCommand('corepack enable', { cwd: workspacePath });
        logger.info(`   ✅ Corepack enabled`);
      } catch (corepackError: unknown) {
        const msg = corepackError instanceof Error ? corepackError.message : String(corepackError);
        logger.warn(`   ⚠️ corepack enable failed (non-fatal): ${msg}`);
      }
    }
  } catch {
    // No package.json or parse error — skip
  }
}

/**
 * Ensure node_modules exists and is not a stale symlink.
 * If missing or symlinked, install dependencies fresh.
 * Enables Corepack when the project declares a packageManager field.
 */
async function ensureDependencies(workspacePath: string): Promise<void> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  const nodeModulesPath = join(workspacePath, 'node_modules');

  // Check if package.json exists — skip if not a Node project
  try {
    await fs.access(join(workspacePath, 'package.json'));
  } catch {
    return;
  }

  let needsInstall = false;
  try {
    const stat = await fs.lstat(nodeModulesPath);
    if (stat.isSymbolicLink()) {
      logger.info(`   🔗 node_modules is a symlink — removing and installing fresh`);
      await fs.unlink(nodeModulesPath);
      needsInstall = true;
    }
  } catch (e: any) {
    if (e.code === 'ENOENT') {
      logger.info(`   📦 node_modules missing — installing dependencies`);
      needsInstall = true;
    }
  }

  if (!needsInstall) return;

  // Enable Corepack if packageManager field is present (e.g. yarn@4.x)
  await enableCorepackIfNeeded(workspacePath);

  // Detect package manager
  let installCmd = 'yarn install --frozen-lockfile';
  try {
    await fs.access(join(workspacePath, 'pnpm-lock.yaml'));
    installCmd = 'pnpm install --frozen-lockfile';
  } catch {
    try {
      await fs.access(join(workspacePath, 'package-lock.json'));
      installCmd = 'npm ci';
    } catch {
      // Default to yarn
    }
  }

  try {
    await execCommand(installCmd, { cwd: workspacePath });
    logger.info(`   ✅ Dependencies installed: ${installCmd}`);
  } catch {
    // Retry without frozen-lockfile
    const fallbackCmd = installCmd
      .replace(' --frozen-lockfile', '')
      .replace(' ci', ' install');
    try {
      await execCommand(fallbackCmd, { cwd: workspacePath });
      logger.info(`   ✅ Dependencies installed (fallback): ${fallbackCmd}`);
    } catch (fallbackError: unknown) {
      const msg = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      logger.error(`   ❌ Dependency install failed: ${msg}`);
    }
  }
}

// ─── runBuildChecksActivity ──────────────────────────────────────────────────
// Fix #1: Package manager detection
// Fix #4: tests-default now actually runs tests
// Fix #5: Reads package.json scripts before running

/**
 * Run build checks with automatic package manager detection and script introspection.
 * - Detects yarn/pnpm/npm/make
 * - Reads package.json scripts to skip missing build/test scripts
 * - 'check' mode: build only
 * - 'tests-default': build + test
 * - 'tests-full': build + test (same, kept for API compat)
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
  let commands: Array<{ label: string; cmd: string }> = [];

  const { primary, ecosystems } = await detectEcosystems(input.workspacePath);
  logger.info(`   Primary ecosystem: ${primary ?? 'none'}`);

  if (primary === 'python' || primary === 'go' || primary === 'rust') {
    commands = getCommandsForEcosystem(primary, input.mode, ecosystems);
    logger.info(`   Multi-language commands: ${commands.map((c) => c.label).join(', ')}`);
  } else {
    await ensureDependencies(input.workspacePath);
    const project = await detectProject(input.workspacePath);
    logger.info(`   Package manager: ${project.pm}`);
    logger.info(`   Monorepo: ${project.isMonorepo}`);
    logger.info(`   Available scripts: ${Object.keys(project.scripts).join(', ') || '(none)'}`);

    if (project.pm === 'unknown' && !project.hasMakefile) {
      logger.info(`   ⏭️ No package.json or Makefile found — skipping build checks`);
      return { ok: true, steps };
    }

    if (project.pm === 'make') {
      commands.push({ label: 'make build', cmd: 'make build' });
    } else if (project.scripts.build) {
      commands.push({ label: `${project.pm} build`, cmd: buildCmd(project.pm, 'build') });
    } else if (project.scripts.typecheck || project.scripts['type-check']) {
      const script = project.scripts.typecheck ? 'typecheck' : 'type-check';
      commands.push({ label: `${project.pm} ${script}`, cmd: buildCmd(project.pm, script) });
    } else {
      logger.info(`   ⏭️ No "build" script in package.json — skipping build step`);
    }

    if (input.mode === 'tests-default' || input.mode === 'tests-full') {
      if (project.pm === 'make') {
        commands.push({ label: 'make test', cmd: 'make test' });
      } else if (project.scripts.test) {
        commands.push({ label: `${project.pm} test`, cmd: buildCmd(project.pm, 'test') });
      } else {
        logger.info(`   ⏭️ No "test" script in package.json — skipping test step`);
      }
    }
  }

  if (commands.length === 0) {
    logger.info(`   ⏭️ No applicable build/test commands found`);
    return { ok: true, steps };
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
        stderr: stderr || (e instanceof Error ? e.message : String(e)),
      });
      logger.error(`   ❌ ${c.label} failed: ${stderr || (e instanceof Error ? e.message : String(e))}`);
      logger.info(`✅ [Activity] Build checks completed with failures`);
      return { ok: false, steps };
    }
  }

  logger.info(`✅ [Activity] Build checks completed successfully`);
  return { ok: true, steps };
}

// ─── runLintActivity ─────────────────────────────────────────────────────────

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

  // Safety net: ensure node_modules exists and is not a stale symlink
  await ensureDependencies(input.workspacePath);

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

// ─── runTargetedBuildCheckActivity ───────────────────────────────────────────
// Fix #2: Monorepo-aware — groups files by package and runs tsc per-package

/**
 * Run targeted build check on only the files the agent changed.
 * Monorepo-aware: groups changed files by workspace and runs tsc per-package
 * with the correct tsconfig.json.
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

  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  // Step 1: Discover changed files
  const changedFiles = await discoverChangedFiles(input.workspacePath);
  logger.info(`   Changed files: ${changedFiles.length}`);
  if (changedFiles.length > 0) {
    logger.info(`   Files: ${changedFiles.slice(0, 10).join(', ')}${changedFiles.length > 10 ? ` ... and ${changedFiles.length - 10} more` : ''}`);
  }

  // Step 2: Filter to TypeScript files only
  const tsFiles = changedFiles.filter(f => /\.(ts|tsx)$/.test(f) && !f.endsWith('.d.ts'));
  logger.info(`   TypeScript files to check: ${tsFiles.length}`);

  if (tsFiles.length === 0) {
    logger.info(`   ⏭️ No TypeScript files changed, skipping build check`);
    return { ok: true, changedFiles, tsFiles: [], stdout: '', stderr: '', skipped: true };
  }

  // Step 3: Detect monorepo
  const project = await detectProject(input.workspacePath);

  if (!project.isMonorepo) {
    // Single project — run tsc from root (original behavior)
    return runTscOnFiles(input.workspacePath, tsFiles, changedFiles, input.timeoutMs);
  }

  // Step 4: Monorepo — resolve workspace directories
  logger.info(`   Monorepo detected, grouping files by workspace`);
  const workspaceDirs = await resolveWorkspaceDirs(input.workspacePath, project.workspaceGlobs);

  // Step 5: Group TS files by workspace directory
  const filesByWorkspace = new Map<string, string[]>(); // wsDir → relative file paths
  const rootFiles: string[] = [];

  for (const file of tsFiles) {
    let matched = false;
    for (const dir of workspaceDirs) {
      if (file.startsWith(dir + '/')) {
        const existing = filesByWorkspace.get(dir) || [];
        existing.push(file);
        filesByWorkspace.set(dir, existing);
        matched = true;
        break;
      }
    }
    if (!matched) {
      rootFiles.push(file);
    }
  }

  logger.info(`   Workspaces with changes: ${filesByWorkspace.size}`);
  for (const entry of Array.from(filesByWorkspace.entries())) {
    logger.info(`     ${entry[0]}: ${entry[1].length} file(s)`);
  }
  if (rootFiles.length > 0) {
    logger.info(`     (root): ${rootFiles.length} file(s)`);
  }

  // Step 6: Run tsc per workspace
  let allOk = true;
  const allStdout: string[] = [];
  const allStderr: string[] = [];

  for (const entry of Array.from(filesByWorkspace.entries())) {
    const wsDir = entry[0];
    const wsFiles = entry[1];
    const wsPath = join(input.workspacePath, wsDir);

    // Check if this workspace has a tsconfig.json
    let hasTsConfig = false;
    try {
      await fs.access(join(wsPath, 'tsconfig.json'));
      hasTsConfig = true;
    } catch { /* no tsconfig */ }

    if (!hasTsConfig) {
      logger.info(`   ⏭️ ${wsDir}: No tsconfig.json, skipping tsc check`);
      continue;
    }

    // Make file paths relative to the workspace directory
    const relativeFiles = wsFiles.map((f: string) => f.slice(wsDir.length + 1));
    const tscCmd = `npx tsc --noEmit --project tsconfig.json`;
    logger.info(`   Running: tsc --noEmit in ${wsDir} (${relativeFiles.length} changed file(s))`);

    try {
      const res = await runWithTimeout(
        execCommand(tscCmd, { cwd: wsPath }),
        input.timeoutMs,
        `tsc (${wsDir})`
      );
      allStdout.push(res.stdout || '');
      logger.info(`   ✅ ${wsDir}: tsc passed`);
    } catch (e: any) {
      allOk = false;
      const stdout = typeof e?.stdout === 'string' ? e.stdout : '';
      const stderr = typeof e?.stderr === 'string' ? e.stderr : (e instanceof Error ? e.message : String(e));
      allStdout.push(stdout);
      allStderr.push(`[${wsDir}] ${stderr}`);
      logger.error(`   ❌ ${wsDir}: tsc failed`);
    }
  }

  // Also check root files if any
  if (rootFiles.length > 0) {
    let hasRootTsConfig = false;
    try {
      await fs.access(join(input.workspacePath, 'tsconfig.json'));
      hasRootTsConfig = true;
    } catch { /* no root tsconfig */ }

    if (hasRootTsConfig) {
      const tscCmd = `npx tsc --noEmit --project tsconfig.json`;
      logger.info(`   Running: tsc --noEmit at root (${rootFiles.length} file(s))`);
      try {
        const res = await runWithTimeout(
          execCommand(tscCmd, { cwd: input.workspacePath }),
          input.timeoutMs,
          'tsc (root)'
        );
        allStdout.push(res.stdout || '');
        logger.info(`   ✅ root: tsc passed`);
      } catch (e: any) {
        allOk = false;
        const stdout = typeof e?.stdout === 'string' ? e.stdout : '';
        const stderr = typeof e?.stderr === 'string' ? e.stderr : (e instanceof Error ? e.message : String(e));
        allStdout.push(stdout);
        allStderr.push(`[root] ${stderr}`);
        logger.error(`   ❌ root: tsc failed`);
      }
    }
  }

  const resultLabel = allOk ? '✅' : '❌';
  logger.info(`${resultLabel} [Activity] Targeted build check ${allOk ? 'passed' : 'failed'} (${filesByWorkspace.size} workspace(s))`);

  return {
    ok: allOk,
    changedFiles,
    tsFiles,
    stdout: allStdout.join('\n'),
    stderr: allStderr.join('\n'),
    skipped: false,
  };
}

/** Run tsc on a flat list of files (single project, non-monorepo). */
async function runTscOnFiles(
  workspacePath: string,
  tsFiles: string[],
  changedFiles: string[],
  timeoutMs: number
): Promise<{
  ok: boolean;
  changedFiles: string[];
  tsFiles: string[];
  stdout: string;
  stderr: string;
  skipped: boolean;
}> {
  const fileArgs = tsFiles.join(' ');
  const tscCmd = `npx tsc --noEmit ${fileArgs}`;
  logger.info(`   Running: tsc --noEmit on ${tsFiles.length} file(s)`);

  try {
    const res = await runWithTimeout(
      execCommand(tscCmd, { cwd: workspacePath }),
      timeoutMs,
      'tsc --noEmit (targeted)'
    );
    logger.info(`   ✅ Targeted build check passed`);
    return { ok: true, changedFiles, tsFiles, stdout: res.stdout || '', stderr: res.stderr || '', skipped: false };
  } catch (e: any) {
    const stdout = typeof e?.stdout === 'string' ? e.stdout : '';
    const stderr = typeof e?.stderr === 'string' ? e.stderr : (e instanceof Error ? e.message : String(e));
    logger.error(`   ❌ Targeted build check failed`);
    logger.error(`   Checked files: ${tsFiles.join(', ')}`);
    return { ok: false, changedFiles, tsFiles, stdout, stderr, skipped: false };
  }
}

// ─── runSmartBuildCheckActivity ──────────────────────────────────────────────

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

  // Safety net: ensure node_modules exists and is not a stale symlink
  await ensureDependencies(workspacePath);

  const project = await detectProject(workspacePath);
  logger.info(`   Package manager: ${project.pm}`);
  logger.info(`   Monorepo detected: ${project.isMonorepo}${project.isMonorepo ? ` (${project.workspaceGlobs.join(', ')})` : ''}`);

  if (!project.isMonorepo) {
    // Single project — run build normally
    logger.info(`   Single project — running full build`);
    return runFullBuildFallback(workspacePath, timeoutMs, [], [], false);
  }

  // --- Get changed files ---
  const changedFiles = await discoverChangedFiles(workspacePath);
  logger.info(`   Changed files: ${changedFiles.length}`);
  if (changedFiles.length === 0) {
    logger.info(`   ⏭️  No changed files detected, skipping build`);
    return { ok: true, steps: [], affectedWorkspaces: [], changedFiles: [], isMonorepo: true };
  }
  if (changedFiles.length > 0) {
    logger.info(`   Files: ${changedFiles.slice(0, 10).join(', ')}${changedFiles.length > 10 ? ` ... +${changedFiles.length - 10} more` : ''}`);
  }

  // --- Resolve workspace directories from globs ---
  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  const workspaceDirs = await resolveWorkspaceDirs(workspacePath, project.workspaceGlobs);
  logger.info(`   Workspace directories: ${workspaceDirs.length} (${workspaceDirs.slice(0, 5).join(', ')}${workspaceDirs.length > 5 ? ' ...' : ''})`);

  // --- Map changed files → affected workspace dirs ---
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
      rootFilesChanged = true;
    }
  }

  // If root config files changed with no workspace changes, fall back to full build
  if (rootFilesChanged && affectedDirs.size === 0) {
    logger.info(`   Root files changed with no workspace changes — running full build`);
    return runFullBuildFallback(workspacePath, timeoutMs, changedFiles, [], true);
  }

  logger.info(`   Affected workspace dirs: ${Array.from(affectedDirs).join(', ')}`);
  logger.info(`   Root files also changed: ${rootFilesChanged}`);

  // --- Read each workspace's package.json to get name and deps ---
  type WorkspaceInfo = { dir: string; name: string; dependencies: string[]; hasScript: boolean };
  const affectedWorkspaces: WorkspaceInfo[] = [];
  const allWorkspaceMap = new Map<string, WorkspaceInfo>();

  for (const dir of workspaceDirs) {
    try {
      const raw = await fs.readFile(join(workspacePath, dir, 'package.json'), 'utf-8');
      const pkg = JSON.parse(raw);
      const deps = [
        ...Object.keys(pkg.dependencies || {}),
        ...Object.keys(pkg.devDependencies || {}),
        ...Object.keys(pkg.peerDependencies || {}),
      ];
      const hasScript = !!(pkg.scripts?.build);
      const info: WorkspaceInfo = { dir, name: pkg.name || dir, dependencies: deps, hasScript };
      allWorkspaceMap.set(info.name, info);
      if (affectedDirs.has(dir)) {
        affectedWorkspaces.push(info);
      }
    } catch {
      // Can't read this workspace's package.json, skip
    }
  }

  // --- Find dependents of affected shared packages ---
  const affectedNames = new Set(affectedWorkspaces.map(w => w.name));
  const dependentsToAdd: WorkspaceInfo[] = [];

  for (const entry of Array.from(allWorkspaceMap.entries())) {
    const name = entry[0];
    const info = entry[1];
    if (affectedNames.has(name)) continue;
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

  // --- Build order — shared/lib packages first, then services ---
  const buildOrder = [...affectedWorkspaces].sort((a, b) => {
    const aIsDep = affectedWorkspaces.some(w => w !== a && w.dependencies.includes(a.name));
    const bIsDep = affectedWorkspaces.some(w => w !== b && w.dependencies.includes(b.name));
    if (aIsDep && !bIsDep) return -1;
    if (!aIsDep && bIsDep) return 1;
    return 0;
  });

  const workspaceNames = buildOrder.map(w => w.name);
  logger.info(`   Build order: ${workspaceNames.join(' → ')}`);

  // --- Run build for each affected workspace ---
  let allOk = true;
  for (const ws of buildOrder) {
    // Skip workspaces without a build script
    if (!ws.hasScript) {
      logger.info(`   ⏭️ ${ws.name}: No "build" script, skipping`);
      continue;
    }

    let cmd: string;
    switch (project.pm) {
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

// ─── Shared Utility Functions ────────────────────────────────────────────────

/** Resolve workspace directories from glob patterns (e.g. "services/*" → ["services/api", "services/web"]). */
async function resolveWorkspaceDirs(workspacePath: string, workspaceGlobs: string[]): Promise<string[]> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  const workspaceDirs: string[] = [];
  for (const glob of workspaceGlobs) {
    if (glob.endsWith('/*')) {
      const parent = glob.slice(0, -2);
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
      workspaceDirs.push(glob);
    }
  }
  return workspaceDirs;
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

  const project = await detectProject(workspacePath);
  const scriptName = project.scripts.build ? 'build' : null;

  if (!scriptName && !project.hasMakefile) {
    logger.info(`   ⏭️ No build script or Makefile — skipping full build`);
    return { ok: true, steps, affectedWorkspaces, changedFiles, isMonorepo };
  }

  const fullBuildCmd = project.hasMakefile && !scriptName
    ? 'make build'
    : buildCmd(project.pm, 'build');

  logger.info(`   Running full build: ${fullBuildCmd}`);
  try {
    const res = await runWithTimeout(
      execCommand(fullBuildCmd, { cwd: workspacePath }),
      timeoutMs,
      fullBuildCmd
    );
    steps.push({ label: fullBuildCmd, ok: true, stdout: res.stdout || '', stderr: res.stderr || '' });
    logger.info(`   ✅ Full build passed`);
    return { ok: true, steps, affectedWorkspaces, changedFiles, isMonorepo };
  } catch (e: any) {
    const stdout = typeof e?.stdout === 'string' ? e.stdout : '';
    const stderr = typeof e?.stderr === 'string' ? e.stderr : (e instanceof Error ? e.message : String(e));
    steps.push({ label: fullBuildCmd, ok: false, stdout, stderr });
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
