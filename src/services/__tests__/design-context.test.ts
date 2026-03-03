/**
 * Design Context Service tests.
 */

import { join } from 'path';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { collectWorkspaceContext, formatContextForPrompt } from '../design-context.service.js';

describe('design-context.service', () => {
  let workspacePath: string;

  beforeEach(() => {
    workspacePath = mkdtempSync(join(tmpdir(), 'design-ctx-test-'));
  });

  afterEach(() => {
    try {
      rmSync(workspacePath, { recursive: true });
    } catch {
      // ignore
    }
  });

  it('returns defaults for empty workspace', async () => {
    const ctx = await collectWorkspaceContext(workspacePath);
    expect(ctx.projectName).toBe('Project');
    expect(ctx.framework).toBe('unknown');
    expect(ctx.cssFramework).toBe('unknown');
    expect(ctx.techStack).toEqual([]);
  });

  it('reads project name from package.json', async () => {
    writeFileSync(
      join(workspacePath, 'package.json'),
      JSON.stringify({ name: 'my-app', description: 'A cool app' })
    );
    const ctx = await collectWorkspaceContext(workspacePath);
    expect(ctx.projectName).toBe('my-app');
    expect(ctx.description).toBe('A cool app');
  });

  it('detects React + Tailwind tech stack', async () => {
    writeFileSync(
      join(workspacePath, 'package.json'),
      JSON.stringify({
        name: 'react-app',
        dependencies: { react: '^18.0.0', 'react-dom': '^18.0.0' },
        devDependencies: { tailwindcss: '^3.0.0', typescript: '^5.0.0' },
      })
    );
    const ctx = await collectWorkspaceContext(workspacePath);
    expect(ctx.framework).toBe('react');
    expect(ctx.cssFramework).toBe('tailwind');
    expect(ctx.techStack).toContain('react');
    expect(ctx.techStack).toContain('tailwindcss');
    expect(ctx.techStack).toContain('typescript');
  });

  it('detects Next.js framework', async () => {
    writeFileSync(
      join(workspacePath, 'package.json'),
      JSON.stringify({ dependencies: { next: '^14.0.0', react: '^18.0.0' } })
    );
    const ctx = await collectWorkspaceContext(workspacePath);
    expect(ctx.framework).toBe('nextjs');
  });

  it('reads description from README when package.json has none', async () => {
    writeFileSync(join(workspacePath, 'README.md'), '# My Project\n\nThis is a great project for testing.\n');
    const ctx = await collectWorkspaceContext(workspacePath);
    expect(ctx.description).toContain('great project');
  });

  it('extracts colors from tailwind config', async () => {
    writeFileSync(
      join(workspacePath, 'tailwind.config.js'),
      `module.exports = { theme: { colors: { primary: '#3b82f6', accent: '#ef4444' } } }`
    );
    const ctx = await collectWorkspaceContext(workspacePath);
    expect(ctx.existingColors).toContain('#3b82f6');
    expect(ctx.existingColors).toContain('#ef4444');
  });

  it('lists existing designs', async () => {
    const designsDir = join(workspacePath, '.numex', 'designs', 'design-abc');
    mkdirSync(designsDir, { recursive: true });
    const ctx = await collectWorkspaceContext(workspacePath);
    expect(ctx.existingDesigns).toContain('design-abc');
  });

  it('applies overrides', async () => {
    const ctx = await collectWorkspaceContext(workspacePath, {
      industry: 'fintech',
      projectName: 'FinApp',
    });
    expect(ctx.industry).toBe('fintech');
    expect(ctx.projectName).toBe('FinApp');
  });

  it('formatContextForPrompt produces readable text', () => {
    const text = formatContextForPrompt({
      projectName: 'TestApp',
      description: 'A test',
      techStack: ['react', 'tailwindcss'],
      cssFramework: 'tailwind',
      framework: 'react',
      existingColors: ['#000'],
      existingDesigns: [],
      industry: 'SaaS',
    });
    expect(text).toContain('TestApp');
    expect(text).toContain('SaaS');
    expect(text).toContain('react');
    expect(text).toContain('tailwind');
  });
});
