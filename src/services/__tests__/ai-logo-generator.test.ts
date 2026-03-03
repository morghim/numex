/**
 * AI Logo Generator tests.
 * Mocks the agentRuntimeRouter to avoid actual agent calls.
 */

import { join } from 'path';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../agent-runtime-router.service.js', () => ({
  agentRuntimeRouter: {
    spawnAgentAndCollectResponse: vi.fn(),
  },
}));

import { generateAILogo, refineAILogo } from '../ai-logo-generator.js';
import { agentRuntimeRouter } from '../agent-runtime-router.service.js';

const MOCK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <rect x="10" y="10" width="180" height="180" rx="20" fill="#2563eb"/>
  <text x="100" y="110" text-anchor="middle" fill="#fff" font-family="system-ui, sans-serif" font-size="32">Logo</text>
</svg>`;

describe('ai-logo-generator', () => {
  let workspacePath: string;

  beforeEach(() => {
    workspacePath = mkdtempSync(join(tmpdir(), 'ai-logo-test-'));
    vi.clearAllMocks();
  });

  afterEach(() => {
    try {
      rmSync(workspacePath, { recursive: true });
    } catch {
      // ignore
    }
  });

  it('generates AI logo when agent returns valid SVG', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      `Here is the logo:\n\`\`\`svg\n${MOCK_SVG}\n\`\`\``
    );

    const result = await generateAILogo(workspacePath, { text: 'TestApp' });
    expect(result.generatedBy).toBe('ai');
    expect(result.svg).toContain('<svg');
    expect(result.svg).toContain('xmlns=');
  });

  it('falls back to template when agent fails', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockRejectedValue(
      new Error('Agent unavailable')
    );

    const result = await generateAILogo(workspacePath, { text: 'Fallback' });
    expect(result.generatedBy).toBe('template');
    expect(result.svg).toContain('<svg');
    expect(result.svg).toContain('Fallback');
  });

  it('falls back to template when agent returns no SVG', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      'I cannot generate SVG right now.'
    );

    const result = await generateAILogo(workspacePath, { text: 'NoSVG' });
    expect(result.generatedBy).toBe('template');
  });

  it('refineAILogo returns refined SVG', async () => {
    const refinedSvg = MOCK_SVG.replace('#2563eb', '#ff0000');
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      `\`\`\`svg\n${refinedSvg}\n\`\`\``
    );

    const result = await refineAILogo(workspacePath, MOCK_SVG, 'use red color');
    expect(result.generatedBy).toBe('ai');
    expect(result.svg).toContain('#ff0000');
  });

  it('refineAILogo returns original on failure', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockRejectedValue(
      new Error('fail')
    );

    const result = await refineAILogo(workspacePath, MOCK_SVG, 'anything');
    expect(result.generatedBy).toBe('template');
    expect(result.svg).toBe(MOCK_SVG);
  });
});
