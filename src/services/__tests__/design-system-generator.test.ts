import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { existsSync } from 'fs';

vi.mock('../agent-runtime-router.service.js', () => ({
  agentRuntimeRouter: { spawnAgentAndCollectResponse: vi.fn() },
}));

import { DEFAULT_COMPONENTS, generateDesignSystem } from '../design-system-generator.js';
import { agentRuntimeRouter } from '../agent-runtime-router.service.js';

const spawnMock = vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse);

function makeTempWorkspace(): string {
  return mkdtempSync(join(tmpdir(), 'design-sys-'));
}

const mockBrandKitJson = JSON.stringify({
  palette: {
    primary: { hex: '#2563eb', name: 'Blue' },
    secondary: { hex: '#64748b', name: 'Slate' },
    accent: { hex: '#f97316', name: 'Orange' },
    neutral: { '50': '#fafafa', '500': '#6b7280', '900': '#111827' },
    success: '#22c55e',
    warning: '#eab308',
    error: '#ef4444',
    info: '#3b82f6',
  },
  typography: {
    heading: { fontFamily: 'Inter', weights: [600, 700] },
    body: { fontFamily: 'Inter', weights: [400, 500] },
    caption: { fontFamily: 'Inter', weights: [400] },
    scale: { base: '1rem', lg: '1.125rem' },
  },
  spacing: { unit: 'rem', scale: [0.25, 0.5, 1, 2] },
  borderRadius: { sm: '0.25rem', md: '0.5rem' },
  logoUsage: { minSize: '32px', clearSpace: '16px', donts: ['Do not stretch'] },
});

const sampleComponent = `export function Button() { return <button>Click</button>; }`;

function wrapJson(json: string): string {
  return '```json\n' + json + '\n```';
}

function wrapTsx(code: string): string {
  return '```tsx\n' + code + '\n```';
}

describe('DEFAULT_COMPONENTS', () => {
  it('contains expected components', () => {
    expect(DEFAULT_COMPONENTS).toContain('button');
    expect(DEFAULT_COMPONENTS).toContain('card');
    expect(DEFAULT_COMPONENTS).toContain('navigation');
    expect(DEFAULT_COMPONENTS).toContain('hero');
  });
});

describe('generateDesignSystem', () => {
  it('generates design system with brand kit and components', async () => {
    const ws = makeTempWorkspace();

    spawnMock.mockResolvedValueOnce(wrapJson(mockBrandKitJson));
    for (let i = 0; i < 2; i++) {
      spawnMock.mockResolvedValueOnce(wrapTsx(sampleComponent));
    }

    const result = await generateDesignSystem(ws, 'ds-test', {
      components: ['button', 'card'],
    });
    expect(result.brandKit).toBeDefined();
    expect(result.brandKit.palette).toBeDefined();
    expect(result.components.length).toBeGreaterThanOrEqual(1);
    expect(result.totalFiles).toBeGreaterThanOrEqual(3);
  });

  it('creates output directory structure', async () => {
    const ws = makeTempWorkspace();

    spawnMock.mockResolvedValueOnce(wrapJson(mockBrandKitJson));
    spawnMock.mockResolvedValueOnce(wrapTsx(sampleComponent));

    await generateDesignSystem(ws, 'ds-dir-test', {
      components: ['button'],
    });

    const baseDir = join(ws, '.numex', 'designs', 'ds-dir-test', 'design-system');
    expect(existsSync(baseDir)).toBe(true);
    expect(existsSync(join(baseDir, 'components'))).toBe(true);
  });
});
