/**
 * Unit tests for validate-implementation activities
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockSpawnAgentAndCollectResponse = vi.fn();
const mockRoute = vi.fn();

vi.mock('../../../services/cursor-agent.service.js', () => ({
  cursorAgentService: {
    spawnAgentAndCollectResponse: (...args: unknown[]) =>
      mockSpawnAgentAndCollectResponse(...args),
  },
}));

vi.mock('../../../services/model-routing.service.js', () => ({
  modelRoutingService: {
    route: (stage: string) => mockRoute(stage),
  },
}));

vi.mock('../../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import {
  runValidateImplementationActivity,
  buildValidateImplementationStoredResult,
} from '../validate-implementation.activities.js';

const baseInput = {
  repo: 'owner/repo',
  issueNumber: 42,
  isPR: true,
  workspacePath: '/workspace',
  issueTitle: 'Add feature',
  issueBody: 'Implement X',
  implementationContext: 'PR #42 changed files:\n- src/foo.ts (+10 -2)',
};

describe('runValidateImplementationActivity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.mockReturnValue({
      model: 'test/validator-model',
      stage: 'planValidation',
      reason: 'stage-default',
    });
  });

  it('returns coverageReport and gaps when agent returns valid JSON', async () => {
    const validResponse = '```json\n{"coverageReport":"Covers all needs","gaps":[]}\n```';
    mockSpawnAgentAndCollectResponse.mockResolvedValue(validResponse);

    const result = await runValidateImplementationActivity(baseInput);

    expect(result.coverageReport).toBe('Covers all needs');
    expect(result.gaps).toEqual([]);
  });

  it('returns gaps when agent reports gaps', async () => {
    const response =
      '{"coverageReport":"Missing items","gaps":[{"description":"Add error handling","severity":"high"}]}';
    mockSpawnAgentAndCollectResponse.mockResolvedValue(response);

    const result = await runValidateImplementationActivity(baseInput);

    expect(result.gaps).toHaveLength(1);
    expect(result.gaps[0].description).toBe('Add error handling');
    expect(result.coverageReport).toBe('Missing items');
  });

  it('returns fallback on parse failure', async () => {
    mockSpawnAgentAndCollectResponse.mockResolvedValue('not json at all');

    const result = await runValidateImplementationActivity(baseInput);

    expect(result.coverageReport).toContain('Could not parse');
    expect(result.gaps).toEqual([]);
  });

  it('returns error message on agent throw', async () => {
    mockSpawnAgentAndCollectResponse.mockRejectedValue(new Error('Agent timeout'));

    const result = await runValidateImplementationActivity(baseInput);

    expect(result.coverageReport).toContain('Validation failed');
    expect(result.gaps).toEqual([]);
  });

  it('calls modelRoutingService.route with planValidation', async () => {
    mockSpawnAgentAndCollectResponse.mockResolvedValue('{"coverageReport":"OK","gaps":[]}');

    await runValidateImplementationActivity(baseInput);

    expect(mockRoute).toHaveBeenCalledWith('planValidation');
  });
});

describe('buildValidateImplementationStoredResult', () => {
  it('builds result with kind and runAt', () => {
    const output = { coverageReport: 'OK', gaps: [{ description: 'Fix X', severity: 'low' as const }] };
    const result = buildValidateImplementationStoredResult(output);

    expect(result.kind).toBe('validate-implementation');
    expect(result.coverageReport).toBe('OK');
    expect(result.gaps).toHaveLength(1);
    expect(result.runAt).toBeDefined();
  });
});
