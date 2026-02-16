/**
 * Integration test: run npm install with NODE_ENV=development (same env as ensureDependencies
 * / installDependencies) and confirm devDependencies are installed.
 * Issue #96: Manual/integration verification that workflow install path installs devDependencies.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execCommand } from '../../../utils/shell.js';

describe('Install with NODE_ENV=development installs devDependencies', () => {
  const installEnv = { ...process.env, NODE_ENV: 'development' };
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'install-devdeps-'));
    await fs.writeFile(
      path.join(tempDir, 'package.json'),
      JSON.stringify({
        name: 'install-devdeps-test',
        version: '1.0.0',
        devDependencies: {
          lodash: '^4.17.21',
        },
      })
    );
  }, 5000);

  afterAll(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  it(
    'installs devDependencies when NODE_ENV=development',
    async () => {
      await execCommand('npm install', { cwd: tempDir, env: installEnv });
      const lodashPath = path.join(tempDir, 'node_modules', 'lodash');
      await expect(fs.access(lodashPath)).resolves.toBeUndefined();
      const pkgPath = path.join(lodashPath, 'package.json');
      const stat = await fs.stat(pkgPath);
      expect(stat.isFile()).toBe(true);
    },
    60_000
  );
});
