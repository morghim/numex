import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

vi.mock('../agent-runtime-router.service.js', () => ({
  agentRuntimeRouter: { spawnAgentAndCollectResponse: vi.fn() },
}));

vi.mock('../design-context.service.js', () => ({
  collectWorkspaceContext: vi.fn().mockResolvedValue({
    projectName: 'TestProject',
    description: '',
    techStack: [],
    cssFramework: 'tailwind',
    framework: 'react',
    existingColors: [],
    existingDesigns: [],
    industry: 'technology',
  }),
  formatContextForPrompt: vi.fn().mockReturnValue('Project: TestProject'),
}));

vi.mock('../design-prompts.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../design-prompts.js')>();
  return {
    ...actual,
    formatContextForPrompt: vi.fn().mockReturnValue('Project: TestProject'),
  };
});

import { generateLayout } from '../layout-generator.js';
import { agentRuntimeRouter } from '../agent-runtime-router.service.js';

const spawnMock = vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse);

function makeTempWorkspace(): string {
  return mkdtempSync(join(tmpdir(), 'layout-'));
}

const sampleTsx = `export default function LandingPage() {
  return <div className="min-h-screen"><h1>Hello</h1></div>;
}`;

function wrapCode(code: string): string {
  return '```tsx\n' + code + '\n```';
}

describe('generateLayout', () => {
  it('generates landing-page layout', async () => {
    const ws = makeTempWorkspace();
    spawnMock.mockResolvedValueOnce(wrapCode(sampleTsx));

    const result = await generateLayout(ws, { layoutType: 'landing-page' });
    expect(result.layoutType).toBe('landing-page');
    expect(result.code).toContain('LandingPage');
  });

  it('returns correct filename for react framework', async () => {
    const ws = makeTempWorkspace();
    spawnMock.mockResolvedValueOnce(wrapCode(sampleTsx));

    const result = await generateLayout(ws, { layoutType: 'landing-page', framework: 'react' });
    expect(result.filename).toMatch(/\.tsx$/);
  });

  it('returns sections list', async () => {
    const ws = makeTempWorkspace();
    spawnMock.mockResolvedValueOnce(wrapCode(sampleTsx));

    const result = await generateLayout(ws, { layoutType: 'landing-page' });
    expect(Array.isArray(result.sections)).toBe(true);
    expect(result.sections.length).toBeGreaterThan(0);
    expect(result.sections).toContain('hero');
  });

  it('throws when agent returns no code', async () => {
    const ws = makeTempWorkspace();
    spawnMock.mockResolvedValueOnce('Sorry, I cannot generate code right now.');

    await expect(
      generateLayout(ws, { layoutType: 'landing-page' }),
    ).rejects.toThrow('No code content found');
  });
});
