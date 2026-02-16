/**
 * Manual verification script: create a temp workspace, run install with NODE_ENV=development
 * (same env as ensureDependencies / installDependencies), and confirm devDependencies are present.
 * Run: npm run verify:install-devdeps  or  npx tsx scripts/dev/verify-install-devdeps.ts
 * Issue #96.
 */

import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execCommand } from '../../src/utils/shell.js';

const installEnv = { ...process.env, NODE_ENV: 'development' };

async function main(): Promise<void> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'verify-install-devdeps-'));
  try {
    await fs.writeFile(
      path.join(tempDir, 'package.json'),
      JSON.stringify({
        name: 'verify-devdeps',
        version: '1.0.0',
        devDependencies: { lodash: '^4.17.21' },
      })
    );
    await execCommand('npm install', { cwd: tempDir, env: installEnv });
    const lodashPath = path.join(tempDir, 'node_modules', 'lodash');
    await fs.access(lodashPath);
    console.log('OK: devDependencies are present (node_modules/lodash exists).');
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error('Verification failed:', err);
    process.exit(1);
  }
);
