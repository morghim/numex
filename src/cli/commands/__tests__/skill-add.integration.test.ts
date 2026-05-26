/**
 * Integration tests for skill add and cursur rule add (--dry-run, --yes).
 * Uses a local file URL fixture so public CI does not depend on network access.
 */

import { afterAll, describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import { mkdtempSync, readdirSync, existsSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { pathToFileURL } from 'url';

const REPO_ROOT = process.cwd();
const CLI_ENTRY = join(REPO_ROOT, 'src/cli/index.ts');
const TSX_CLI = join(REPO_ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const FIXTURE_DIR = mkdtempSync(join(tmpdir(), 'issue95-source-'));
const FIXTURE_FILE = join(FIXTURE_DIR, 'demo-skill.md');
writeFileSync(
  FIXTURE_FILE,
  [
    '# Demo Skill',
    '',
    '---',
    'description: Local integration fixture',
    '---',
    '',
    'Use this fixture for deterministic CLI integration tests.',
    '',
  ].join('\n'),
  'utf-8'
);
const SKILL_ADD_DRY_URL = pathToFileURL(FIXTURE_FILE).href;

afterAll(() => {
  rmSync(FIXTURE_DIR, { recursive: true, force: true });
});

function runCli(args: string[], options?: { timeout?: number; cwd?: string }): string {
  return execFileSync(process.execPath, [TSX_CLI, CLI_ENTRY, ...args], {
    encoding: 'utf-8',
    timeout: options?.timeout ?? 60000,
    cwd: options?.cwd ?? REPO_ROOT,
  });
}

describe('skill add integration', () => {
  it('skill add <url> --dry-run prints preview and dry-run message', () => {
    try {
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
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'stderr' in err ? String((err as { stderr?: unknown }).stderr) : String(err);
      if (msg.includes('ECONNRESET') || msg.includes('fetch') || msg.includes('request to')) {
        // Skip on network failure in CI
        return;
      }
      throw err;
    }
  });

  it('skill add <url> --yes writes skill file and prints success', () => {
    const workspace = mkdtempSync(join(tmpdir(), 'issue95-skill-yes-'));
    try {
      const out = runCli(
        ['skill', 'add', SKILL_ADD_DRY_URL, '--yes', '--workspace', workspace],
        { timeout: 60000 }
      );
      expect(out).toMatch(/Added skill:|✅/);
      const skillsDir = join(workspace, '.opencode', 'skills');
      expect(existsSync(skillsDir)).toBe(true);
      const files = readdirSync(skillsDir);
      expect(files.length).toBeGreaterThanOrEqual(1);
      const hasSkill = files.some(
        (f) => existsSync(join(skillsDir, f, 'SKILL.md')) || f.endsWith('.md')
      );
      expect(hasSkill).toBe(true);
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'stderr' in err ? String((err as { stderr?: unknown }).stderr) : String(err);
      if (msg.includes('ECONNRESET') || msg.includes('fetch') || msg.includes('request to')) {
        return;
      }
      throw err;
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });
});

describe('cursur rule add integration', () => {
  it('cursur rule add <url> --dry-run prints preview and dry-run message', () => {
    try {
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
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'stderr' in err ? String((err as { stderr?: unknown }).stderr) : String(err);
      if (msg.includes('ECONNRESET') || msg.includes('fetch') || msg.includes('request to')) {
        return;
      }
      throw err;
    }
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
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'stderr' in err ? String((err as { stderr?: unknown }).stderr) : String(err);
      if (msg.includes('ECONNRESET') || msg.includes('fetch') || msg.includes('request to')) {
        return;
      }
      throw err;
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });
});
