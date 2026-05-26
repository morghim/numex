/**
 * Flutter strategy: flutter pub get, flutter build, flutter test, flutter analyze.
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

export const flutterStrategy: BuildStrategy = {
  name: 'flutter',
  async detect(workspacePath: string): Promise<boolean> {
    return fileExists(workspacePath, 'pubspec.yaml');
  },

  async getContext(): Promise<ProjectContext> {
    return { scripts: {}, isMonorepo: false, workspaceGlobs: [], pm: undefined };
  },

  async install(workspacePath: string): Promise<void> {
    const { execCommand } = await import('../../../utils/shell.js');
    await execCommand('flutter pub get', { cwd: workspacePath });
  },

  buildCommand(): string | null {
    return 'flutter build apk --debug';
  },

  testCommand(): string | null {
    return 'flutter test';
  },

  lintCommand(): string | null {
    return 'flutter analyze';
  },

  promptLabel(): string {
    return 'Flutter (Dart)';
  },

  dockerImage(): string {
    return 'ghcr.io/cirruslabs/flutter:3.22.0';
  },
};
