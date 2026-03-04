/**
 * DesignService unit tests: CRUD, workspace validation, id collision,
 * AI routing, and new design types.
 */

import { join } from 'path';
import { mkdtempSync, rmSync } from 'fs';
import { readFile } from 'fs/promises';
import { tmpdir } from 'os';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../agent-runtime-router.service.js', () => ({
  agentRuntimeRouter: {
    spawnAgentAndCollectResponse: vi.fn(),
  },
}));

import { designService, ensureWorkspaceValid } from '../design.service.js';
import { agentRuntimeRouter } from '../agent-runtime-router.service.js';

const MOCK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <rect x="10" y="10" width="180" height="180" rx="20" fill="#2563eb"/>
  <text x="100" y="110" text-anchor="middle" fill="#fff" font-family="system-ui" font-size="24">AI Logo</text>
</svg>`;

const MOCK_BRAND_KIT = {
  palette: {
    primary: { hex: '#2563eb', name: 'Primary Blue' },
    secondary: { hex: '#64748b', name: 'Slate' },
    accent: { hex: '#f97316', name: 'Orange' },
    neutral: { '50': '#f8fafc', '100': '#f1f5f9', '900': '#0f172a' },
    success: '#22c55e', warning: '#eab308', error: '#ef4444', info: '#3b82f6',
  },
  typography: {
    heading: { fontFamily: 'Inter', weights: [600, 700] },
    body: { fontFamily: 'Inter', weights: [400, 500] },
    caption: { fontFamily: 'Inter', weights: [400] },
    scale: { base: '1rem', lg: '1.125rem' },
  },
  spacing: { unit: '0.25rem', scale: [0, 1, 2, 4, 8] },
  borderRadius: { sm: '0.25rem', md: '0.5rem', lg: '0.75rem', xl: '1rem', full: '9999px' },
  logoUsage: { minSize: '32px', clearSpace: '1x', donts: ['stretch'] },
};

describe('DesignService', () => {
  let workspacePath: string;

  beforeEach(() => {
    workspacePath = mkdtempSync(join(tmpdir(), 'design-service-test-'));
    vi.clearAllMocks();
  });

  afterEach(() => {
    try {
      rmSync(workspacePath, { recursive: true });
    } catch {
      // ignore
    }
  });

  it('ensureWorkspaceValid throws if path does not exist', async () => {
    await expect(ensureWorkspaceValid(join(workspacePath, 'nonexistent'))).rejects.toThrow(
      /does not exist or is not writable/
    );
  });

  // --- Template logo (v1 backward compat) ---

  it('create list show delete (template logo)', async () => {
    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'Test',
      shape: 'circle',
    });
    expect(created.id).toMatch(/^design-/);
    expect(created.type).toBe('logo');
    expect(created.artifactPaths).toContain('logo.svg');
    expect(created.generatedBy).toBe('template');

    const list = await designService.list(workspacePath);
    expect(list.length).toBe(1);
    expect(list[0].id).toBe(created.id);

    const show = await designService.get(workspacePath, created.id);
    expect(show).not.toBeNull();
    expect(show!.id).toBe(created.id);

    const del = await designService.delete(workspacePath, created.id);
    expect(del.deleted).toBe(created.id);
    const after = await designService.get(workspacePath, created.id);
    expect(after).toBeNull();
  });

  it('design_create with existing id returns error', async () => {
    const created = await designService.create(workspacePath, { type: 'logo', id: 'my-id' });
    expect(created.id).toBe('my-id');
    await expect(
      designService.create(workspacePath, { type: 'logo', id: 'my-id' })
    ).rejects.toThrow(/already exists/);
  });

  it('design_update merges params and re-generates template logo', async () => {
    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'Old',
      shape: 'circle',
    });
    const updated = await designService.update(workspacePath, created.id, {
      text: 'New',
      primary_color: '#ff0000',
    });
    expect(updated).not.toBeNull();
    expect(updated!.params?.text).toBe('New');
    expect(updated!.params?.primary_color).toBe('#ff0000');
  });

  it('design_delete is idempotent', async () => {
    const result = await designService.delete(workspacePath, 'non-existent-id');
    expect(result.deleted).toBe('non-existent-id');
  });

  it('design_list with type filter and limit', async () => {
    await designService.create(workspacePath, { type: 'logo' });
    await designService.create(workspacePath, { type: 'logo' });
    const list = await designService.list(workspacePath, 'logo', 1);
    expect(list.length).toBe(1);
    const all = await designService.list(workspacePath, undefined, 10);
    expect(all.length).toBe(2);
  });

  // --- AI logo ---

  it('creates AI logo when use_ai=true', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      `\`\`\`svg\n${MOCK_SVG}\n\`\`\``
    );

    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'AIApp',
      use_ai: true,
      style: 'minimalist',
      industry: 'fintech',
    });

    expect(created.generatedBy).toBe('ai');
    expect(created.artifactPaths).toContain('logo.svg');
    expect(created.params?.use_ai).toBe(true);
    expect(created.params?.style).toBe('minimalist');
  });

  it('auto-detects AI from style/industry params', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      `\`\`\`svg\n${MOCK_SVG}\n\`\`\``
    );

    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'Auto',
      style: 'bold',
    });

    expect(created.generatedBy).toBe('ai');
  });

  it('falls back to template when AI fails', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockRejectedValue(
      new Error('Agent down')
    );

    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'Fallback',
      use_ai: true,
    });

    expect(created.generatedBy).toBe('template');
    expect(created.artifactPaths).toContain('logo.svg');
  });

  // --- AI refinement ---

  it('refines logo with feedback', async () => {
    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'Refine',
      shape: 'circle',
    });

    const refinedSvg = MOCK_SVG.replace('#2563eb', '#10b981');
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      `\`\`\`svg\n${refinedSvg}\n\`\`\``
    );

    const updated = await designService.update(workspacePath, created.id, {
      feedback: 'use green colors',
    });

    expect(updated).not.toBeNull();
    expect(updated!.generatedBy).toBe('ai');
  });

  // --- Brand kit ---

  it('creates branding design with brand kit', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      `\`\`\`json\n${JSON.stringify(MOCK_BRAND_KIT)}\n\`\`\``
    );

    const created = await designService.create(workspacePath, {
      type: 'branding',
      industry: 'fintech',
      tone: 'professional',
    });

    expect(created.type).toBe('branding');
    expect(created.format).toBe('json');
    expect(created.generatedBy).toBe('ai');
    expect(created.artifactPaths).toContain('brand-kit.json');
    expect(created.artifactPaths).toContain('design-tokens.css');
    expect(created.artifactPaths).toContain('tailwind.theme.js');

    // Verify brand-kit.json was written correctly
    const brandKitPath = join(workspacePath, '.numex', 'designs', created.id, 'brand-kit.json');
    const brandKitData = JSON.parse(await readFile(brandKitPath, 'utf-8'));
    expect(brandKitData.palette.primary.hex).toBe('#2563eb');
  });

  // --- strategy fields persistence ---

  it('persists archetype, competitors, and fontPairing in metadata', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(MOCK_SVG);

    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'StratTest',
      use_ai: true,
      archetype: 'innovator',
      competitors: ['acme', 'globex'],
      fontPairing: { heading: 'Montserrat', body: 'Open Sans' },
    });

    const meta = await designService.get(workspacePath, created.id);
    expect(meta).toBeDefined();
    expect((meta!.params as any).archetype).toBe('innovator');
    expect((meta!.params as any).competitors).toEqual(['acme', 'globex']);
    expect((meta!.params as any).fontPairing).toEqual({ heading: 'Montserrat', body: 'Open Sans' });
  });

  it('omits strategy fields from metadata when not provided', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(MOCK_SVG);

    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'Plain',
      use_ai: true,
    });

    const meta = await designService.get(workspacePath, created.id);
    expect((meta!.params as any).archetype).toBeUndefined();
    expect((meta!.params as any).competitors).toBeUndefined();
    expect((meta!.params as any).fontPairing).toBeUndefined();
  });

  // --- UI component ---

  it('creates UI component design', async () => {
    const mockComponent = `export function Button() { return <button className="px-4 py-2">Click</button>; }`;
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      `\`\`\`tsx\n${mockComponent}\n\`\`\``
    );

    const created = await designService.create(workspacePath, {
      type: 'ui',
      component_type: 'button',
      component_description: 'A primary action button',
    });

    expect(created.type).toBe('ui');
    expect(created.generatedBy).toBe('ai');
    expect(created.artifactPaths.some((p) => p.includes('Button.tsx'))).toBe(true);
  });

  it('creates ui design without component_type (metadata only)', async () => {
    const created = await designService.create(workspacePath, { type: 'ui' });
    expect(created.type).toBe('ui');
    expect(created.generatedBy).toBe('template');
    expect(created.artifactPaths).toHaveLength(0);
  });
});
