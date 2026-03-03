/**
 * UI Generator tests.
 * Mocks agentRuntimeRouter to avoid actual agent calls.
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

import { generateUIComponent } from '../ui-generator.js';
import { agentRuntimeRouter } from '../agent-runtime-router.service.js';

const MOCK_COMPONENT = `export interface ButtonProps {
  label: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary';
}

export function Button({ label, onClick, variant = 'primary' }: ButtonProps) {
  return (
    <button
      onClick={onClick}
      className={\`px-4 py-2 rounded-lg font-medium \${
        variant === 'primary' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-800'
      }\`}
    >
      {label}
    </button>
  );
}`;

describe('ui-generator', () => {
  let workspacePath: string;

  beforeEach(() => {
    workspacePath = mkdtempSync(join(tmpdir(), 'ui-gen-test-'));
    vi.clearAllMocks();
  });

  afterEach(() => {
    try {
      rmSync(workspacePath, { recursive: true });
    } catch {
      // ignore
    }
  });

  it('generates UI component from agent response', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      `Here's the component:\n\`\`\`tsx\n${MOCK_COMPONENT}\n\`\`\``
    );

    const result = await generateUIComponent(workspacePath, {
      componentType: 'button',
      framework: 'react',
      cssFramework: 'tailwind',
    });

    expect(result.componentType).toBe('button');
    expect(result.framework).toBe('react');
    expect(result.filename).toBe('Button.tsx');
    expect(result.code).toContain('ButtonProps');
  });

  it('throws when agent returns no code', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      'I cannot generate components right now.'
    );

    await expect(
      generateUIComponent(workspacePath, { componentType: 'card' })
    ).rejects.toThrow('No code content found');
  });

  it('uses correct extension for vue', async () => {
    vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
      `\`\`\`vue\n<template><div>Card</div></template>\n\`\`\``
    );

    const result = await generateUIComponent(workspacePath, {
      componentType: 'card',
      framework: 'vue',
    });

    expect(result.filename).toBe('Card.vue');
  });
});
