/**
 * Node.js strategy: yarn, pnpm, or npm based on lockfile.
 * Enables Corepack when packageManager field is present.
 */

import type { BuildStrategy, ProjectContext } from './types.js';

async function fileExists(workspacePath: string, file: string): Promise<boolean> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');
  try {
    await fs.access(join(workspacePath, file));
    return true;
  } catch {
    return false;
  }
}

async function readPackageJson(workspacePath: string): Promise<Record<string, unknown> | null> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');
  try {
    const raw = await fs.readFile(join(workspacePath, 'package.json'), 'utf-8');
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function getPm(workspacePath: string, lockfileChecks: { pnpm: boolean; npm: boolean }): 'pnpm' | 'npm' | 'yarn' {
  if (lockfileChecks.pnpm) return 'pnpm';
  if (lockfileChecks.npm) return 'npm';
  return 'yarn';
}

export const nodeStrategy: BuildStrategy = {
  name: 'node',
  async detect(workspacePath: string): Promise<boolean> {
    return (await readPackageJson(workspacePath)) !== null;
  },

  async getContext(workspacePath: string): Promise<ProjectContext> {
    const pkg = await readPackageJson(workspacePath);
    const scripts =
      pkg?.scripts && typeof pkg.scripts === 'object' && !Array.isArray(pkg.scripts)
        ? (pkg.scripts as Record<string, string>)
        : {};
    let workspaceGlobs: string[] = [];
    const workspaces = pkg?.workspaces;
    if (workspaces) {
      if (Array.isArray(workspaces)) workspaceGlobs = workspaces;
      else {
        const packages = (workspaces as { packages?: string[] })?.packages;
        if (Array.isArray(packages)) workspaceGlobs = packages;
      }
    }
    const pnpm = await fileExists(workspacePath, 'pnpm-lock.yaml');
    const npm = await fileExists(workspacePath, 'package-lock.json');
    const pm = getPm(workspacePath, { pnpm, npm });
    return {
      scripts,
      isMonorepo: workspaceGlobs.length > 0,
      workspaceGlobs,
      pm,
    };
  },

  async install(): Promise<void> {
    // Install is handled by build.activities ensureDependencies (Node-specific).
    // Strategy doesn't run install to avoid duplicating Corepack/lockfile logic.
  },

  buildCommand(context: ProjectContext): string | null {
    const pm = context.pm ?? 'yarn';
    if (context.scripts.build) return nodeBuildCmd(pm, 'build');
    if (context.scripts.typecheck) return nodeBuildCmd(pm, 'typecheck');
    if (context.scripts['type-check']) return nodeBuildCmd(pm, 'type-check');
    return null;
  },

  testCommand(context: ProjectContext): string | null {
    if (context.scripts.test) return nodeBuildCmd(context.pm ?? 'yarn', 'test');
    return null;
  },

  lintCommand(context: ProjectContext): string | null {
    if (context.scripts.lint) return nodeBuildCmd(context.pm ?? 'yarn', 'lint');
    return null;
  },

  promptLabel(context?: ProjectContext): string {
    const pm = context?.pm ?? 'yarn';
    return `${pm} (Node.js)`;
  },

  dockerImage(): string {
    return 'node:20-slim';
  },
};

/** Build command for Node given pm and script name. */
export function nodeBuildCmd(pm: string, script: string): string {
  switch (pm) {
    case 'pnpm':
      return `pnpm run ${script}`;
    case 'npm':
      return `npm run ${script}`;
    default:
      return `yarn ${script}`;
  }
}
