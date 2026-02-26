/**
 * PHP Composer strategy: composer install, phpunit/artisan test, phpstan/pint lint.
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

export const phpComposerStrategy: BuildStrategy = {
  name: 'composer',
  async detect(workspacePath: string): Promise<boolean> {
    return fileExists(workspacePath, 'composer.json');
  },

  async getContext(workspacePath: string): Promise<ProjectContext> {
    const { promises: fs } = await import('fs');
    const { join } = await import('path');
    let scripts: Record<string, string> = {};
    try {
      const raw = await fs.readFile(join(workspacePath, 'composer.json'), 'utf-8');
      const data = JSON.parse(raw) as { scripts?: Record<string, string> };
      if (data.scripts && typeof data.scripts === 'object') scripts = data.scripts;
    } catch {
      /* ignore */
    }
    return { scripts, isMonorepo: false, workspaceGlobs: [], pm: undefined };
  },

  async install(workspacePath: string): Promise<void> {
    const { execCommand } = await import('../../../utils/shell.js');
    await execCommand('composer install --no-interaction', { cwd: workspacePath });
  },

  buildCommand(): string | null {
    return null; // PHP typically has no compile step
  },

  testCommand(): string | null {
    return null; // Caller will resolve: vendor/bin/phpunit or php artisan test
  },

  lintCommand(): string | null {
    return null; // Caller may try vendor/bin/phpstan or vendor/bin/pint
  },

  promptLabel(): string {
    return 'Composer (PHP 8.x)';
  },

  dockerImage(): string {
    return 'composer:2';
  },
};
