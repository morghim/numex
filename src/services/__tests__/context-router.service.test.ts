/**
 * Unit tests for Context Router Service
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { routeContextNeeds } from '../context-router.service.js';

vi.mock('../../config/index.js', () => ({
  config: {
    compressorModelUrl: '',
    localModelBaseUrl: '',
  },
}));

describe('Context Router Service', () => {
  beforeEach(() => {
    process.env.CONTEXT_ROUTER_USE_MODEL = '';
  });

  it('returns heuristic context needs when router model not enabled', async () => {
    const result = await routeContextNeeds({
      title: 'Fix login bug',
      description: '',
      filesToModify: ['src/auth.ts'],
      filesToRead: [],
    });
    expect(result.usedModelOverride).toBe(false);
    expect(result.contextNeeds.taskType).toBe('fix');
    expect(result.contextNeeds.includeErrorPrevention).toBe(true);
  });

  it('respects triggerCommand /plan', async () => {
    const result = await routeContextNeeds(
      { title: 'Do something', description: '', filesToModify: [], filesToRead: [] },
      '/plan'
    );
    expect(result.contextNeeds.taskType).toBe('plan');
  });
});
