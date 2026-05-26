/**
 * Build Activities
 * Temporal activities for running build and test checks.
 *
 * Supports (via build-strategies):
 *  - Node: yarn / pnpm / npm with package.json script introspection
 *  - PHP: Composer (PHP 8.x)
 *  - Flutter: pub get, build, test, analyze
 *  - Makefile fallback
 *  - Monorepo-aware targeted build checks
 */

import * as path from 'path';
import { logger } from '../../utils/logger.js';
import { execCommand } from '../../utils/shell.js';
import { execMaybeInSandbox } from '../../utils/sandbox.js';
import { getWorkspaceVerifyConfig } from '../../webhook/automation/workspace-config.js';
import { detectBuildStrategy } from './build-strategies/index.js';
import type { DetectedProject } from './build-strategies/index.js';

/** Resolve docker image for a detected project (strategy.dockerImage or null). */
function resolveDockerImage(detected: DetectedProject | null | undefined): string | null {
  if (!detected) return null;
  return detected.strategy.dockerImage?.(detected.context) ?? null;
}

// ─── Shared Helpers ──────────────────────────────────────────────────────────

export interface ProjectInfo {
  /** 'yarn' | 'pnpm' | 'npm' | 'make' | 'flutter' | 'composer' | 'unknown' */
  pm: string;
  /** Available scripts (from package.json or composer.json) */
  scripts: Record<string, string>;
  isMonorepo: boolean;
  workspaceGlobs: string[];
  hasMakefile: boolean;
  /** Set when detection used strategy (for workflows that need promptLabel/buildCommand). */
  detected?: DetectedProject;
}

/**
 * Detect project type using build-strategy registry.
 * Enables Corepack for Node when packageManager field is present.
 */
async function detectProject(workspacePath: string): Promise<ProjectInfo> {
  const detected = await detectBuildStrategy(workspacePath);
  if (!detected) {
    return {
      pm: 'unknown',
      scripts: {},
      isMonorepo: false,
      workspaceGlobs: [],
      hasMakefile: false,
    };
  }
  const { strategy, context } = detected;
  if (strategy.name === 'node') {
    await enableCorepackIfNeeded(workspacePath);
  }
  return {
    pm: context.pm ?? strategy.name,
    scripts: context.scripts,
    isMonorepo: context.isMonorepo,
    workspaceGlobs: context.workspaceGlobs,
    hasMakefile: strategy.name === 'make',
    detected,
  };
}

/** Build the correct command for a given script and package manager (Node). */
function buildCmd(pm: string, script: string): string {
  switch (pm) {
    case 'pnpm': return `pnpm run ${script}`;
    case 'npm':  return `npm run ${script}`;
    case 'make': return `make ${script}`;
    default:     return `yarn ${script}`;
  }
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
 * Ensure dependencies are installed (Node: node_modules; Flutter: pub get; PHP: composer install).
 * Enables Corepack for Node when packageManager field is present.
 * When sandbox builds are enabled, install commands run inside the strategy's Docker image.
 */
async function ensureDependencies(workspacePath: string): Promise<void> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  const detected = await detectBuildStrategy(workspacePath);
  if (!detected) return;

  const { strategy, context } = detected;
  const dockerImage = resolveDockerImage(detected);

  if (strategy.name === 'flutter') {
    try {
      await execMaybeInSandbox('flutter pub get', workspacePath, dockerImage, { allowNetwork: true });
      logger.info(`   ✅ Dependencies installed (flutter)`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn(`   ⚠️ flutter pub get failed (non-fatal): ${msg}`);
    }
    return;
  }

  if (strategy.name === 'composer') {
    try {
      await execMaybeInSandbox('composer install --no-interaction', workspacePath, dockerImage, { allowNetwork: true });
      logger.info(`   ✅ Dependencies installed (composer)`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn(`   ⚠️ composer install failed (non-fatal): ${msg}`);
    }
    return;
  }

  if (strategy.name !== 'node') return;

  const nodeModulesPath = join(workspacePath, 'node_modules');
  let needsInstall = false;
  try {
    const stat = await fs.lstat(nodeModulesPath);
    if (stat.isSymbolicLink()) {
      logger.info(`   🔗 node_modules is a symlink — removing and installing fresh`);
      await fs.unlink(nodeModulesPath);
      needsInstall = true;
    }
  } catch (e: unknown) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
      logger.info(`   📦 node_modules missing — installing dependencies`);
      needsInstall = true;
    }
  }

  if (!needsInstall) return;

  await enableCorepackIfNeeded(workspacePath);

  const pm = context.pm ?? 'yarn';
  const installCmd = pm === 'pnpm' ? 'pnpm install --frozen-lockfile' : pm === 'npm' ? 'npm ci' : 'yarn install --frozen-lockfile';

  try {
    await execMaybeInSandbox(installCmd, workspacePath, dockerImage, { allowNetwork: true });
    logger.info(`   ✅ Dependencies installed: ${installCmd}`);
  } catch {
    const fallbackCmd = installCmd
      .replace(' --frozen-lockfile', '')
      .replace(' ci', ' install');
    try {
      await execMaybeInSandbox(fallbackCmd, workspacePath, dockerImage, { allowNetwork: true });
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
 * Run build checks using build-strategy (Node/pnpm/yarn/npm, Flutter, PHP, Make).
 * - 'check' mode: build only
 * - 'tests-default' / 'tests-full': build + test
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

  await ensureDependencies(input.workspacePath);

  const detected = await detectBuildStrategy(input.workspacePath);
  if (!detected) {
    logger.info(`   ⏭️ No supported project detected — skipping build checks`);
    return { ok: true, steps: [] };
  }

  const { strategy, context } = detected;
  const dockerImage = resolveDockerImage(detected);
  logger.info(`   Strategy: ${strategy.name}`);
  logger.info(`   Prompt label: ${strategy.promptLabel(context)}`);
  if (dockerImage) logger.info(`   Sandbox image: ${dockerImage}`);

  const steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> = [];
  const commands: Array<{ label: string; cmd: string }> = [];

  const buildCmdStr = strategy.buildCommand(context);
  if (buildCmdStr) {
    commands.push({ label: buildCmdStr, cmd: buildCmdStr });
  } else {
    logger.info(`   ⏭️ No build command for this strategy`);
  }

  if (input.mode === 'tests-default' || input.mode === 'tests-full') {
    const testCmdStr = strategy.testCommand(context);
    if (testCmdStr) commands.push({ label: testCmdStr, cmd: testCmdStr });
    else logger.info(`   ⏭️ No test command for this strategy`);
  }

  if (commands.length === 0) {
    logger.info(`   ⏭️ No applicable build/test commands found`);
    return { ok: true, steps };
  }

  for (const c of commands) {
    try {
      logger.info(`   Running: ${c.label}`);
      const res = await runWithTimeout(
        execMaybeInSandbox(c.cmd, input.workspacePath, dockerImage, { timeoutMs: input.timeoutMs }),
        input.timeoutMs,
        c.label
      );
      steps.push({ label: c.label, ok: true, stdout: res.stdout || '', stderr: res.stderr || '' });
      logger.info(`   ✅ ${c.label} completed`);
    } catch (e: unknown) {
      const errObj = e as { stdout?: string; stderr?: string };
      const stdout = typeof errObj?.stdout === 'string' ? errObj.stdout : '';
      const stderr = typeof errObj?.stderr === 'string' ? errObj.stderr : '';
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

// ─── getBuildStrategyInfoActivity ────────────────────────────────────────────

/**
 * Return strategy info (promptLabel, buildCommand, testCommand) for a workspace.
 * Used by workflows to build strategy-aware prompts (e.g. Builder Agent, fix prompt).
 */
export async function getBuildStrategyInfoActivity(workspacePath: string): Promise<BuildStrategyInfo | null> {
  const detected = await detectBuildStrategy(workspacePath);
  if (!detected) return null;
  const { strategy, context } = detected;
  return {
    promptLabel: strategy.promptLabel(context),
    buildCommand: strategy.buildCommand(context) ?? '',
    testCommand: strategy.testCommand(context) ?? null,
  };
}

// ─── runLintActivity ─────────────────────────────────────────────────────────

function isMissingLintScript(stderr: string): boolean {
  return /missing script|Unknown script|Command ".*" not found/i.test(stderr);
}

function isPmNotFound(stderr: string): boolean {
  return /command not found|not found|: command not found/i.test(stderr);
}

/**
 * Run lint: use strategy lint command when available, else try yarn → npm → eslint fallback.
 */
export async function runLintActivity(input: {
  workspacePath: string;
  timeoutMs: number;
}): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  logger.info(`🔍 [Activity] Running lint`);
  logger.info(`   Workspace: ${input.workspacePath}`);

  await ensureDependencies(input.workspacePath);

  const timeoutMs = input.timeoutMs;
  const detected = await detectBuildStrategy(input.workspacePath);
  const dockerImage = resolveDockerImage(detected);

  if (detected) {
    const lintCmd = detected.strategy.lintCommand(detected.context);
    if (lintCmd) {
      try {
        const res = await runWithTimeout(
          execMaybeInSandbox(lintCmd, input.workspacePath, dockerImage, { timeoutMs }),
          timeoutMs,
          lintCmd
        );
        logger.info(`   ✅ lint (${detected.strategy.name}) completed`);
        return { ok: true, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
      } catch (e: unknown) {
        const err = e as Error & { stdout?: string; stderr?: string };
        const stdout = typeof err?.stdout === 'string' ? err.stdout : '';
        const stderr = typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e));
        logger.error(`   ❌ lint (${detected.strategy.name}) failed`);
        return { ok: false, stdout, stderr };
      }
    }
    // Strategy has no lint command (e.g. PHP/Composer, Flutter, Make). Do not run Node-only fallback.
    if (detected.strategy.name !== 'node') {
      logger.info(`   ⏭️ No lint command for strategy "${detected.strategy.name}" — skipping lint`);
      return { ok: true, stdout: '', stderr: '' };
    }
  }

  // Fallback: Node-only yarn → npm → eslint (for Node projects without lint script or no strategy)
  const eslintFallbackCmd = 'npx eslint@8 . --ext .ts,.tsx,.js,.jsx --max-warnings 0';
  try {
    const res = await runWithTimeout(
      execMaybeInSandbox('yarn lint', input.workspacePath, dockerImage, { timeoutMs }),
      timeoutMs,
      'yarn lint'
    );
    logger.info(`   ✅ yarn lint completed`);
    return { ok: true, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
  } catch (e: unknown) {
    const stderr: string = typeof (e as Error & { stderr?: string })?.stderr === 'string' ? (e as Error & { stderr?: string }).stderr ?? '' : (e instanceof Error ? e.message : String(e));
    if (!isMissingLintScript(stderr) && !isPmNotFound(stderr)) {
      const stdout: string = typeof (e as Error & { stdout?: string })?.stdout === 'string' ? (e as Error & { stdout?: string }).stdout ?? '' : '';
      logger.error(`   ❌ yarn lint failed: ${stderr}`);
      return { ok: false, stdout, stderr };
    }
  }

  try {
    const res = await runWithTimeout(
      execMaybeInSandbox('npm run lint', input.workspacePath, dockerImage, { timeoutMs }),
      timeoutMs,
      'npm run lint'
    );
    logger.info(`   ✅ npm run lint completed`);
    return { ok: true, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
  } catch (npmErr: unknown) {
    const npmStderr: string = typeof (npmErr as Error & { stderr?: string })?.stderr === 'string' ? (npmErr as Error & { stderr?: string }).stderr ?? '' : (npmErr instanceof Error ? npmErr.message : String(npmErr));
    if (isMissingLintScript(npmStderr)) {
      try {
        const fallback = await runWithTimeout(
          execMaybeInSandbox(eslintFallbackCmd, input.workspacePath, dockerImage, { timeoutMs }),
          timeoutMs,
          'eslint'
        );
        logger.info(`   ✅ eslint (fallback) completed`);
        return { ok: true, stdout: fallback.stdout ?? '', stderr: fallback.stderr ?? '' };
      } catch (eslintErr: unknown) {
        const fbStdout: string = typeof (eslintErr as Error & { stdout?: string })?.stdout === 'string' ? (eslintErr as Error & { stdout?: string }).stdout ?? '' : '';
        const fbStderr: string = typeof (eslintErr as Error & { stderr?: string })?.stderr === 'string' ? (eslintErr as Error & { stderr?: string }).stderr ?? '' : (eslintErr instanceof Error ? eslintErr.message : String(eslintErr));
        logger.error(`   ❌ eslint fallback failed`);
        return { ok: false, stdout: fbStdout, stderr: fbStderr };
      }
    }
    const npmStdout: string = typeof (npmErr as Error & { stdout?: string })?.stdout === 'string' ? (npmErr as Error & { stdout?: string }).stdout ?? '' : '';
    logger.error(`   ❌ npm run lint failed: ${npmStderr}`);
    return { ok: false, stdout: npmStdout, stderr: npmStderr };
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

    const targetedDetected = await detectBuildStrategy(wsPath);
    const targetedImage = resolveDockerImage(targetedDetected);
    try {
      const res = await runWithTimeout(
        execMaybeInSandbox(tscCmd, wsPath, targetedImage, { timeoutMs: input.timeoutMs }),
        input.timeoutMs,
        `tsc (${wsDir})`
      );
      allStdout.push(res.stdout || '');
      logger.info(`   ✅ ${wsDir}: tsc passed`);
    } catch (e: unknown) {
      allOk = false;
      const err = e as Error & { stderr?: string; stdout?: string };
      const stdout = typeof err?.stdout === 'string' ? err.stdout : '';
      const stderr = typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e));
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
      const rootDetected = await detectBuildStrategy(input.workspacePath);
      const rootImage = resolveDockerImage(rootDetected);
      try {
        const res = await runWithTimeout(
          execMaybeInSandbox(tscCmd, input.workspacePath, rootImage, { timeoutMs: input.timeoutMs }),
          input.timeoutMs,
          'tsc (root)'
        );
        allStdout.push(res.stdout || '');
        logger.info(`   ✅ root: tsc passed`);
      } catch (e: unknown) {
        allOk = false;
        const err = e as Error & { stderr?: string; stdout?: string };
        const stdout = typeof err?.stdout === 'string' ? err.stdout : '';
        const stderr = typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e));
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

  const tscDetected = await detectBuildStrategy(workspacePath);
  const tscImage = resolveDockerImage(tscDetected);
  try {
    const res = await runWithTimeout(
      execMaybeInSandbox(tscCmd, workspacePath, tscImage, { timeoutMs }),
      timeoutMs,
      'tsc --noEmit (targeted)'
    );
    logger.info(`   ✅ Targeted build check passed`);
    return { ok: true, changedFiles, tsFiles, stdout: res.stdout || '', stderr: res.stderr || '', skipped: false };
  } catch (e: unknown) {
    const err = e as Error & { stderr?: string; stdout?: string };
    const stdout = typeof err?.stdout === 'string' ? err.stdout : '';
    const stderr = typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e));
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
export interface BuildStrategyInfo {
  promptLabel: string;
  buildCommand: string;
  testCommand: string | null;
}

export async function runSmartBuildCheckActivity(input: {
  workspacePath: string;
  timeoutMs: number;
}): Promise<{
  ok: boolean;
  steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }>;
  affectedWorkspaces: string[];
  changedFiles: string[];
  isMonorepo: boolean;
  strategyInfo?: BuildStrategyInfo;
}> {
  const { workspacePath, timeoutMs } = input;
  const steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> = [];

  logger.info(`🧠 [Activity] Running smart build check`);
  logger.info(`   Workspace: ${workspacePath}`);
  logger.info(`   Timeout: ${timeoutMs}ms`);

  await ensureDependencies(workspacePath);

  const detected = await detectBuildStrategy(workspacePath);
  const strategyInfo: BuildStrategyInfo | undefined = detected
    ? {
        promptLabel: detected.strategy.promptLabel(detected.context),
        buildCommand: detected.strategy.buildCommand(detected.context) ?? '',
        testCommand: detected.strategy.testCommand(detected.context) ?? null,
      }
    : undefined;

  const project = await detectProject(workspacePath);
  logger.info(`   Package manager: ${project.pm}`);
  logger.info(`   Monorepo detected: ${project.isMonorepo}${project.isMonorepo ? ` (${project.workspaceGlobs.join(', ')})` : ''}`);

  // --- No strategy at root: discover subdirs with package.json and run build/test in affected subdirs ---
  if (!project.detected) {
    const subdirs = await discoverPackageJsonDirs(workspacePath);
    if (subdirs.length > 0) {
      const changedFiles = await discoverChangedFiles(workspacePath);
      const affectedDirs = new Set<string>();
      for (const file of changedFiles) {
        for (const dir of subdirs) {
          if (file === dir || file.startsWith(dir + '/')) {
            affectedDirs.add(dir);
            break;
          }
        }
      }
      const toBuild = affectedDirs.size > 0 ? Array.from(affectedDirs).sort() : subdirs;
      logger.info(`   Subdirs with package.json: ${subdirs.join(', ')}; building: ${toBuild.join(', ')}`);

      let firstStrategyInfo: BuildStrategyInfo | undefined;
      let allOk = true;
      const { join } = await import('path');

      for (const subdir of toBuild) {
        const subdirPath = join(workspacePath, subdir);
        await ensureDependencies(subdirPath);
        const subDetected = await detectBuildStrategy(subdirPath);
        if (!subDetected) continue;
        const subStrategyInfo: BuildStrategyInfo = {
          promptLabel: subDetected.strategy.promptLabel(subDetected.context),
          buildCommand: subDetected.strategy.buildCommand(subDetected.context) ?? '',
          testCommand: subDetected.strategy.testCommand(subDetected.context) ?? null,
        };
        if (!firstStrategyInfo) firstStrategyInfo = subStrategyInfo;

        const buildCmdStr = subDetected.strategy.buildCommand(subDetected.context);
        if (buildCmdStr) {
          const dockerImage = resolveDockerImage(subDetected);
          try {
            const res = await runWithTimeout(
              execMaybeInSandbox(buildCmdStr, subdirPath, dockerImage, { timeoutMs }),
              timeoutMs,
              `build ${subdir}`
            );
            steps.push({ label: `build ${subdir}`, ok: true, stdout: res.stdout ?? '', stderr: res.stderr ?? '' });
          } catch (e: unknown) {
            allOk = false;
            const err = e as Error & { stdout?: string; stderr?: string };
            steps.push({
              label: `build ${subdir}`,
              ok: false,
              stdout: typeof err?.stdout === 'string' ? err.stdout : '',
              stderr: typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e)),
            });
            break;
          }
        }
        const testCmdStr = subDetected.strategy.testCommand(subDetected.context);
        if (testCmdStr) {
          const dockerImage = resolveDockerImage(subDetected);
          try {
            const res = await runWithTimeout(
              execMaybeInSandbox(testCmdStr, subdirPath, dockerImage, { timeoutMs }),
              timeoutMs,
              `test ${subdir}`
            );
            steps.push({ label: `test ${subdir}`, ok: true, stdout: res.stdout ?? '', stderr: res.stderr ?? '' });
          } catch (e: unknown) {
            allOk = false;
            const err = e as Error & { stdout?: string; stderr?: string };
            steps.push({
              label: `test ${subdir}`,
              ok: false,
              stdout: typeof err?.stdout === 'string' ? err.stdout : '',
              stderr: typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e)),
            });
            break;
          }
        }
      }

      return {
        ok: allOk,
        steps,
        affectedWorkspaces: toBuild,
        changedFiles: await discoverChangedFiles(workspacePath),
        isMonorepo: false,
        strategyInfo: firstStrategyInfo,
      };
    }
    logger.info(`   Single project — running full build`);
    const result = await runFullBuildFallback(workspacePath, timeoutMs, [], [], false);
    return { ...result, strategyInfo };
  }

  if (!project.isMonorepo) {
    logger.info(`   Single project — running full build`);
    const result = await runFullBuildFallback(workspacePath, timeoutMs, [], [], false);
    return { ...result, strategyInfo };
  }

  // --- Get changed files ---
  const changedFiles = await discoverChangedFiles(workspacePath);
  logger.info(`   Changed files: ${changedFiles.length}`);
  if (changedFiles.length === 0) {
    logger.info(`   ⏭️  No changed files detected, skipping build`);
    return { ok: true, steps: [], affectedWorkspaces: [], changedFiles: [], isMonorepo: true, strategyInfo };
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

  if (rootFilesChanged && affectedDirs.size === 0) {
    logger.info(`   Root files changed with no workspace changes — running full build`);
    const result = await runFullBuildFallback(workspacePath, timeoutMs, changedFiles, [], true);
    return { ...result, strategyInfo };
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
    const result = await runFullBuildFallback(workspacePath, timeoutMs, changedFiles, [], true);
    return { ...result, strategyInfo };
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
    const smartDetected = await detectBuildStrategy(workspacePath);
    const smartImage = resolveDockerImage(smartDetected);
    try {
      const res = await runWithTimeout(
        execMaybeInSandbox(cmd, workspacePath, smartImage, { timeoutMs }),
        timeoutMs,
        label
      );
      steps.push({ label, ok: true, stdout: res.stdout || '', stderr: res.stderr || '' });
      logger.info(`   ✅ ${label} passed`);
    } catch (e: unknown) {
      allOk = false;
      const err = e as Error & { stderr?: string; stdout?: string };
      const stdout = typeof err?.stdout === 'string' ? err.stdout : '';
      const stderr = typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e));
      steps.push({ label, ok: false, stdout, stderr });
      logger.error(`   ❌ ${label} failed`);
      // Stop on first failure — agent needs to fix this workspace first
      break;
    }
  }

  logger.info(`${allOk ? '✅' : '❌'} [Activity] Smart build check ${allOk ? 'passed' : 'failed'} (${workspaceNames.length} workspace(s))`);
  return { ok: allOk, steps, affectedWorkspaces: workspaceNames, changedFiles, isMonorepo: true, strategyInfo };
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

/**
 * Discover subdirectories that contain package.json (for workspaces with no root package.json).
 * Skips node_modules. Scans up to maxDepth levels below workspacePath.
 */
export async function discoverPackageJsonDirs(
  workspacePath: string,
  options?: { maxDepth?: number }
): Promise<string[]> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');
  const maxDepth = options?.maxDepth ?? 4;
  const found: string[] = [];

  async function scan(dir: string, depth: number): Promise<void> {
    if (depth > maxDepth) return;
    let entries: import('fs').Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      if (!entry.isDirectory()) continue;
      const full = join(dir, entry.name);
      const rel = full.slice(workspacePath.length).replace(/^\//, '');
      try {
        await fs.access(join(full, 'package.json'));
        found.push(rel);
      } catch {
        // no package.json, recurse
        await scan(full, depth + 1);
      }
    }
  }

  await scan(workspacePath, 1);
  return found.sort();
}

/**
 * Resolve the effective workspace path for build/test when project may be in a subdir.
 * If root has a strategy, returns root. Else discovers subdirs with package.json,
 * maps changed files to affected subdirs, and returns the first affected subdir path
 * (or root if none).
 */
export async function getEffectiveWorkspacePathActivity(workspacePath: string): Promise<{
  effectivePath: string;
  subdir?: string;
}> {
  const { join } = await import('path');
  const detected = await detectBuildStrategy(workspacePath);
  if (detected) {
    return { effectivePath: workspacePath };
  }
  const subdirs = await discoverPackageJsonDirs(workspacePath);
  if (subdirs.length === 0) {
    return { effectivePath: workspacePath };
  }
  const changedFiles = await discoverChangedFiles(workspacePath);
  const affectedDirs = new Set<string>();
  for (const file of changedFiles) {
    for (const dir of subdirs) {
      if (file === dir || file.startsWith(dir + '/')) {
        affectedDirs.add(dir);
        break;
      }
    }
  }
  const firstAffected = affectedDirs.size > 0
    ? Array.from(affectedDirs).sort()[0]
    : subdirs[0];
  const subdir = firstAffected ?? subdirs[0];
  return {
    effectivePath: join(workspacePath, subdir),
    subdir,
  };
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

/**
 * Return list of changed files in the workspace (git-based).
 * Used by verify-fix loop to restrict agent fixes to only changed files.
 */
export async function getChangedFilesActivity(input: {
  workspacePath: string;
}): Promise<{ changedFiles: string[] }> {
  const changedFiles = await discoverChangedFiles(input.workspacePath);
  logger.info(`   Changed files: ${changedFiles.length}`);
  if (changedFiles.length > 0 && changedFiles.length <= 20) {
    logger.info(`   Files: ${changedFiles.join(', ')}`);
  } else if (changedFiles.length > 20) {
    logger.info(`   Files: ${changedFiles.slice(0, 10).join(', ')} ... +${changedFiles.length - 10} more`);
  }
  return { changedFiles };
}

/** Fallback: run the project's full build script (strategy-aware). */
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
  let fullBuildCmd: string | null = null;

  if (project.detected) {
    fullBuildCmd = project.detected.strategy.buildCommand(project.detected.context);
  }
  if (!fullBuildCmd && project.scripts.build) {
    fullBuildCmd = buildCmd(project.pm, 'build');
  }
  if (!fullBuildCmd && project.hasMakefile) {
    fullBuildCmd = 'make build';
  }
  if (!fullBuildCmd && (project.scripts.typecheck || project.scripts['type-check'])) {
    const script = project.scripts.typecheck ? 'typecheck' : 'type-check';
    fullBuildCmd = buildCmd(project.pm, script);
  }

  if (!fullBuildCmd) {
    logger.info(`   ⏭️ No build script or Makefile — skipping full build`);
    return { ok: true, steps, affectedWorkspaces, changedFiles, isMonorepo };
  }

  const fullBuildImage = resolveDockerImage(project.detected);
  logger.info(`   Running full build: ${fullBuildCmd}`);
  try {
    const res = await runWithTimeout(
      execMaybeInSandbox(fullBuildCmd, workspacePath, fullBuildImage, { timeoutMs }),
      timeoutMs,
      fullBuildCmd
    );
    steps.push({ label: fullBuildCmd, ok: true, stdout: res.stdout || '', stderr: res.stderr || '' });
    logger.info(`   ✅ Full build passed`);
    return { ok: true, steps, affectedWorkspaces, changedFiles, isMonorepo };
  } catch (e: unknown) {
    const err = e as Error & { stderr?: string; stdout?: string };
    const stdout = typeof err?.stdout === 'string' ? err.stdout : '';
    const stderr = typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e));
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

// ─── runVerifyScriptActivity ──────────────────────────────────────────────────

/**
 * Run a workspace verify script or command. Used when .opencode/project.json sets verify.script.
 * - If script looks like a path (./ or / or contains / without spaces), resolve relative to workspace and run with sh.
 * - Otherwise run as a shell command in workspacePath.
 */
export async function runVerifyScriptActivity(input: {
  workspacePath: string;
  script: string;
  timeoutMs: number;
}): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  const { workspacePath, script, timeoutMs } = input;
  logger.info('🔍 [Activity] Running verify script');
  logger.info(`   Workspace: ${workspacePath}`);
  logger.info(`   Script: ${script}`);

  const isPathLike =
    script.startsWith('./') ||
    script.startsWith('/') ||
    (!script.includes(' ') && script.includes('/'));
  const cmd = isPathLike ? `sh "${path.resolve(workspacePath, script)}"` : script;

  try {
    const res = await runWithTimeout(
      execCommand(cmd, { cwd: workspacePath, timeoutMs }),
      timeoutMs,
      'verify script'
    );
    const stdout = res.stdout ?? '';
    const stderr = res.stderr ?? '';
    logger.info('✅ [Activity] Verify script completed successfully');
    return { ok: true, stdout, stderr };
  } catch (e: unknown) {
    const err = e as Error & { stdout?: string; stderr?: string };
    const stdout = typeof err?.stdout === 'string' ? err.stdout : '';
    const stderr = typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e));
    logger.error('❌ [Activity] Verify script failed');
    return { ok: false, stdout, stderr };
  }
}

// ─── getWorkspaceVerifyConfigActivity ────────────────────────────────────────

/**
 * Load verify config for a workspace (file-first: .opencode/project.json then DB).
 * Used by agent-coordination workflow before the verify-fix loop.
 */
export async function getWorkspaceVerifyConfigActivity(
  workspacePath: string
): Promise<{ verifyScript?: string; verifyAgentPrompt?: string | null }> {
  logger.info('🔍 [Activity] Getting workspace verify config');
  logger.info(`   Workspace: ${workspacePath}`);
  const verify = await getWorkspaceVerifyConfig(workspacePath);
  return {
    verifyScript: verify?.script,
    verifyAgentPrompt: verify?.agentPrompt ?? undefined,
  };
}
