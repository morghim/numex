/**
 * Integration tests for skill add and cursur rule add (--dry-run, --yes).
 * Runs CLI with real fetch; use a stable public URL.
 */

import { describe, it, expect } from 'vitest';
import { execSync } from 'child_process';

const CLI_ENTRY = 'src/cli/index.ts';
const SKILL_ADD_DRY_URL = 'https://raw.githubusercontent.com/node-fetch/node-fetch/main/README.md';

function runCli(args: string[], options?: { timeout?: number }): string {
  const cmd = `npx tsx ${CLI_ENTRY} ${args.join(' ')}`;
  return execSync(cmd, {
    encoding: 'utf-8',
    timeout: options?.timeout ?? 20000,
    cwd: process.cwd(),
  });
}

describe('skill add integration', () => {
  it('skill add <url> --dry-run prints preview and dry-run message', () => {
    const out = runCli([
      'skill',
      'add',
      SKILL_ADD_DRY_URL,
      '--dry-run',
      '--workspace',
      '/tmp/issue95-integration',
    ]);
    expect(out).toContain('Dry run');
    expect(out).toMatch(/Skill to add|Name:|Source:/);
  });
});

describe('cursur rule add integration', () => {
  it('cursur rule add <url> --dry-run prints preview and dry-run message', () => {
    const out = runCli([
      'cursur',
      'rule',
      'add',
      SKILL_ADD_DRY_URL,
      '--dry-run',
      '--workspace',
      '/tmp/issue95-integration',
    ]);
    expect(out).toContain('Dry run');
    expect(out).toMatch(/Rule to add|Name:|Source:/);
  });
});
