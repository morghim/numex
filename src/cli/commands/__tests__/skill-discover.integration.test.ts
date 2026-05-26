/**
 * Integration tests for skill discover (workspace analysis → detect needs → search → security → add).
 * Uses a temp workspace with package.json and a local skill file.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const REPO_ROOT = process.cwd();
const CLI_ENTRY = join(REPO_ROOT, 'src/cli/index.ts');
const TSX_CLI = join(REPO_ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');

function runCli(args: string[], options?: { timeout?: number; cwd?: string }): string {
  return execFileSync(process.execPath, [TSX_CLI, CLI_ENTRY, ...args], {
    encoding: 'utf-8',
    timeout: options?.timeout ?? 30000,
    cwd: options?.cwd ?? REPO_ROOT,
  });
}

describe('skill discover integration', () => {
  let workspace: string;

  beforeEach(() => {
    workspace = mkdtempSync(join(tmpdir(), 'skill-discover-'));
    writeFileSync(
      join(workspace, 'package.json'),
      JSON.stringify({
        name: 'test-app',
        dependencies: { react: '18.0.0', typescript: '5.0.0' },
        devDependencies: { vitest: '1.0.0' },
      }),
      'utf-8'
    );
    mkdirSync(join(workspace, '.cursur', 'skills-cursor', 'create-skill'), { recursive: true });
    writeFileSync(
      join(workspace, '.cursur', 'skills-cursor', 'create-skill', 'SKILL.md'),
      `---
name: create-skill
description: Create Cursor Agent Skills
---
# create-skill

Use when you want to create a new skill.
`,
      'utf-8'
    );
  });

  afterEach(() => {
    rmSync(workspace, { recursive: true, force: true });
  });

  it('skill discover --dry-run prints workspace analysis and candidates', () => {
    const out = runCli(['skill', 'discover', '--dry-run', '--workspace', workspace]);
    expect(out).toContain('Workspace analysis');
    expect(out).toMatch(/Stack:|Required topics|Needed topics/);
    expect(out).toContain('Candidates');
    expect(out).toContain('Dry run');
  });

  it('skill discover --yes adds skills to .cursur/skills', () => {
    const out = runCli(['skill', 'discover', '--yes', '--workspace', workspace]);
    expect(out).toMatch(/Added:|✅/);
    const skillsDir = join(workspace, '.cursur', 'skills');
    expect(existsSync(skillsDir)).toBe(true);
    const dirs = readdirSync(skillsDir);
    expect(dirs.length).toBeGreaterThanOrEqual(1);
    const hasSkillMd = dirs.some((d) => existsSync(join(skillsDir, d, 'SKILL.md')));
    expect(hasSkillMd).toBe(true);
  });

  it('skill discover --no-gap-analysis runs without gap filter', () => {
    const out = runCli(['skill', 'discover', '--dry-run', '--no-gap-analysis', '--workspace', workspace]);
    expect(out).toContain('Workspace analysis');
    expect(out).toContain('Dry run');
  });
});
