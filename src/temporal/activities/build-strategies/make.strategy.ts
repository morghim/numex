/**
 * Makefile strategy: build/test via make targets.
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

export const makeStrategy: BuildStrategy = {
  name: 'make',
  async detect(workspacePath: string): Promise<boolean> {
    return fileExists(workspacePath, 'Makefile');
  },

  async getContext(): Promise<ProjectContext> {
    return { scripts: {}, isMonorepo: false, workspaceGlobs: [], pm: undefined };
  },

  async install(): Promise<void> {},

  buildCommand(): string | null {
    return 'make build';
  },

  testCommand(): string | null {
    return 'make test';
  },

  lintCommand(): string | null {
    return null;
  },

  promptLabel(): string {
    return 'Make';
  },

  dockerImage(): string | null {
    return null;
  },
};
