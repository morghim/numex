/**
 * Integration tests for skill add and cursur rule add (--dry-run, --yes).
 * Runs CLI with real fetch; use a stable public URL.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import { mkdtempSync, readdirSync, existsSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const REPO_ROOT = process.cwd();
const CLI_ENTRY = join(REPO_ROOT, 'src/cli/index.ts');
const TSX_CLI = join(REPO_ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const SKILL_ADD_DRY_URL = 'https://raw.githubusercontent.com/node-fetch/node-fetch/main/README.md';

function runCli(args: string[], options?: { timeout?: number; cwd?: string }): string {
  return execFileSync(process.execPath, [TSX_CLI, CLI_ENTRY, ...args], {
    encoding: 'utf-8',
    timeout: options?.timeout ?? 20000,
    cwd: options?.cwd ?? REPO_ROOT,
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

  it('skill add <url> --yes writes skill file and prints success', () => {
    const workspace = mkdtempSync(join(tmpdir(), 'issue95-skill-yes-'));
    try {
      const out = runCli(
        ['skill', 'add', SKILL_ADD_DRY_URL, '--yes', '--workspace', workspace],
        { timeout: 20000 }
      );
      expect(out).toMatch(/Added skill:|✅/);
      const skillsDir = join(workspace, '.opencode', 'skills');
      expect(existsSync(skillsDir)).toBe(true);
      const files = readdirSync(skillsDir);
      expect(files.length).toBeGreaterThanOrEqual(1);
      // Skills are stored as <name>/SKILL.md
      const hasSkill = files.some(
        (f) => existsSync(join(skillsDir, f, 'SKILL.md')) || f.endsWith('.md')
      );
      expect(hasSkill).toBe(true);
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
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

  it('cursur rule add <url> --yes writes rule file and prints success', () => {
    const workspace = mkdtempSync(join(tmpdir(), 'issue95-rule-yes-'));
    try {
      const out = runCli(
        ['cursur', 'rule', 'add', SKILL_ADD_DRY_URL, '--yes', '--workspace', workspace],
        { timeout: 20000, cwd: workspace }
      );
      expect(out).toMatch(/Added rule:|✅/);
      const rulesDir = join(workspace, '.cursur', 'rules');
      expect(existsSync(rulesDir)).toBe(true);
      const files = readdirSync(rulesDir);
      expect(files.length).toBeGreaterThanOrEqual(1);
      expect(files.some((f) => f.endsWith('.mdc'))).toBe(true);
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });
});
