import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

vi.mock('../agent-runtime-router.service.js', () => ({
  agentRuntimeRouter: { spawnAgentAndCollectResponse: vi.fn() },
}));

import { generateLogoVariations } from '../design-variations.service.js';
import { agentRuntimeRouter } from '../agent-runtime-router.service.js';

const spawnMock = vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse);

function makeTempWorkspace(): string {
  return mkdtempSync(join(tmpdir(), 'variations-'));
}

const svgA = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#2563eb"/></svg>';
const svgB = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="80" height="80" x="10" y="10" fill="#dc2626"/></svg>';

function wrapSvg(svg: string): string {
  return '```svg\n' + svg + '\n```';
}

describe('generateLogoVariations', () => {
  it('generates multiple variations when AI succeeds', async () => {
    const ws = makeTempWorkspace();
    spawnMock.mockResolvedValueOnce(wrapSvg(svgA));
    spawnMock.mockResolvedValueOnce(wrapSvg(svgB));

    const result = await generateLogoVariations(ws, { text: 'Test' }, 2);
    expect(result.variations.length).toBe(2);
    expect(result.variations[0].generatedBy).toBe('ai');
  });

  it('falls back to template variations when AI fails', async () => {
    const ws = makeTempWorkspace();
    spawnMock.mockRejectedValue(new Error('AI unavailable'));

    const result = await generateLogoVariations(ws, { text: 'Test' }, 2);
    expect(result.variations.length).toBe(2);
    expect(result.variations.every((v) => v.generatedBy === 'template')).toBe(true);
  });

  it('returns correct total count', async () => {
    const ws = makeTempWorkspace();
    spawnMock.mockResolvedValueOnce(wrapSvg(svgA));
    spawnMock.mockResolvedValueOnce(wrapSvg(svgB));
    spawnMock.mockResolvedValueOnce(wrapSvg(svgA));

    const result = await generateLogoVariations(ws, { text: 'Test' }, 3);
    expect(result.total).toBe(3);
  });

  it('each variation has an index', async () => {
    const ws = makeTempWorkspace();
    spawnMock.mockResolvedValueOnce(wrapSvg(svgA));
    spawnMock.mockResolvedValueOnce(wrapSvg(svgB));

    const result = await generateLogoVariations(ws, { text: 'Test' }, 2);
    const indices = result.variations.map((v) => v.index);
    expect(indices).toContain(0);
    expect(indices).toContain(1);
  });
});
