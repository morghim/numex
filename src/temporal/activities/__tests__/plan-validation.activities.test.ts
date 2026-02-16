/**
 * Unit tests for plan-validation activities
 * Mocked agent, correct modelStage (planValidation), empty gaps on parse failure.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockSpawnAgentAndCollectResponse = vi.fn();
const mockRoute = vi.fn();
const mockSavePending = vi.fn();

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

vi.mock('../../../services/plan-validation.service.js', () => ({
  planValidationService: {
    savePending: (...args: unknown[]) => mockSavePending(...args),
  },
}));

vi.mock('../../../config/index.js', () => ({
  config: { planValidationEnabled: true },
}));

// Import after mocks
import { config } from '../../../config/index.js';
import {
  validatePlanActivity,
  savePlanValidationPendingActivity,
} from '../plan-validation.activities.js';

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

  it('returns approved without calling agent when planValidationEnabled is false', async () => {
    const original = (config as { planValidationEnabled?: boolean }).planValidationEnabled;
    (config as { planValidationEnabled?: boolean }).planValidationEnabled = false;

    const result = await validatePlanActivity(baseInput);

    expect(result).toEqual({
      gaps: [],
      decision: 'approved',
      reason: 'Approved: plan validation disabled.',
    });
    expect(mockSpawnAgentAndCollectResponse).not.toHaveBeenCalled();
    (config as { planValidationEnabled?: boolean }).planValidationEnabled = original;
  });
});

describe('savePlanValidationPendingActivity', () => {
  const saveInput = {
    workspacePath: '/workspace',
    projectId: 'proj-1',
    taskId: 'task-1',
    repo: 'owner/repo',
    issueNumber: 90,
    validationResult: 'pending' as const,
    reason: null as string | null,
    skipHumanValidation: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns saved: true when savePending resolves', async () => {
    mockSavePending.mockResolvedValue(undefined);

    const result = await savePlanValidationPendingActivity(saveInput);

    expect(result).toEqual({ saved: true });
    expect(mockSavePending).toHaveBeenCalledTimes(1);
    expect(mockSavePending).toHaveBeenCalledWith({
      workspacePath: '/workspace',
      projectId: 'proj-1',
      taskId: 'task-1',
      repo: 'owner/repo',
      issueNumber: 90,
      validationResult: 'pending',
      reason: null,
    });
  });

  it('returns saved: true with validationResult approved when skipHumanValidation is true', async () => {
    mockSavePending.mockResolvedValue(undefined);

    const result = await savePlanValidationPendingActivity({
      ...saveInput,
      skipHumanValidation: true,
    });

    expect(result).toEqual({ saved: true });
    expect(mockSavePending).toHaveBeenCalledWith(
      expect.objectContaining({ validationResult: 'approved' })
    );
  });

  it('returns saved: false when savePending rejects', async () => {
    mockSavePending.mockRejectedValue(new Error('DB error'));

    const result = await savePlanValidationPendingActivity(saveInput);

    expect(result).toEqual({ saved: false });
  });
});
