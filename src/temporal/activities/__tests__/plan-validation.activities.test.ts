/**
 * Unit tests for plan-validation activities
 * Mocked agent, correct modelStage (planValidation), empty gaps on parse failure.
 */
/// <reference path="../../../vitest.d.ts" />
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

vi.mock('../../../config/index.js', () => ({
  config: { planValidationEnabled: true },
}));

// Import after mocks
import { validatePlanActivity } from '../plan-validation.activities.js';

const baseInput = {
  planText: '## Plan\nDo something.',
  goalContext: { title: 'Test task', description: 'Desc' },
  workspacePath: '/workspace',
};

describe('validatePlanActivity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.mockReturnValue({ model: 'test/validator-model', stage: 'planValidation', reason: 'stage-default' });
  });

  it('returns gaps when mocked agent returns valid gap JSON', async () => {
    const validResponse = '```json\n{"gaps":[{"description":"Missing rollback"}]}\n```';
    mockSpawnAgentAndCollectResponse.mockResolvedValue(validResponse);

    const result = await validatePlanActivity(baseInput);

    expect(result.gaps).toHaveLength(1);
    expect(result.gaps[0].description).toBe('Missing rollback');
  });

  it('returns empty gaps on parse failure (invalid JSON)', async () => {
    mockSpawnAgentAndCollectResponse.mockResolvedValue('not valid json');

    const result = await validatePlanActivity(baseInput);

    expect(result.gaps).toEqual([]);
  });

  it('returns empty gaps when agent returns empty gaps array', async () => {
    mockSpawnAgentAndCollectResponse.mockResolvedValue('{"gaps":[]}');

    const result = await validatePlanActivity(baseInput);

    expect(result.gaps).toEqual([]);
  });

  it('calls modelRoutingService.route with planValidation and passes model to agent', async () => {
    mockSpawnAgentAndCollectResponse.mockResolvedValue('{"gaps":[]}');

    await validatePlanActivity(baseInput);

    expect(mockRoute).toHaveBeenCalledWith('planValidation');
    expect(mockSpawnAgentAndCollectResponse).toHaveBeenCalledWith(
      expect.any(String),
      '/workspace',
      expect.objectContaining({
        model: 'test/validator-model',
        timeout: 2 * 60 * 1000,
      })
    );
  });

  it('returns empty gaps when agent throws', async () => {
    mockSpawnAgentAndCollectResponse.mockRejectedValue(new Error('Agent failed'));

    const result = await validatePlanActivity(baseInput);

    expect(result.gaps).toEqual([]);
  });
});
