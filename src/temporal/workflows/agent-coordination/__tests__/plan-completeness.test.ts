/**
 * Unit tests for plan-completeness helper
 * Tests types and behavior with mocked activities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ensurePlanCompleteness,
  type PlanCompletenessParams,
  type PlanCompletenessResult,
  type PlanCompletenessActivities,
} from '../plan-completeness.js';

vi.mock('@temporalio/workflow', () => ({
  log: { info: vi.fn(), warn: vi.fn() },
}));

describe('plan-completeness', () => {
  describe('PlanCompletenessParams and PlanCompletenessResult types', () => {
    it('accepts valid params with optional fields', () => {
      const params: PlanCompletenessParams = {
        workspacePath: '/proj',
        agentWorkspacePath: '/ws',
        taskId: 'task-1',
      };
      expect(params.maxIterations).toBeUndefined();
      const withOpts: PlanCompletenessParams = {
        ...params,
        resumeSessionId: 'ses_1',
        maxIterations: 3,
      };
      expect(withOpts.maxIterations).toBe(3);
    });

    it('PlanCompletenessResult has required shape', () => {
      const result: PlanCompletenessResult = {
        allComplete: true,
        completedCount: 5,
        totalCount: 5,
        iterations: 1,
      };
      expect(result.allComplete).toBe(true);
      expect(result.iterations).toBe(1);
    });
  });

  describe('ensurePlanCompleteness', () => {
    let mockActivities: PlanCompletenessActivities;

    beforeEach(() => {
      mockActivities = {
        getTodosByTaskActivity: vi.fn(),
        getAgentResponseActivity: vi.fn(),
        checkTodosCompletionActivity: vi.fn(),
      };
    });

    it('returns allComplete true when no todos exist', async () => {
      vi.mocked(mockActivities.getTodosByTaskActivity).mockResolvedValue([]);

      const result = await ensurePlanCompleteness(
        { workspacePath: '/proj', agentWorkspacePath: '/ws', taskId: 't1', maxIterations: 2 },
        mockActivities
      );

      expect(result.allComplete).toBe(true);
      expect(result.completedCount).toBe(0);
      expect(result.totalCount).toBe(0);
      expect(result.iterations).toBe(1);
      expect(mockActivities.getAgentResponseActivity).not.toHaveBeenCalled();
    });

    it('returns allComplete true when checkTodosCompletionActivity returns true', async () => {
      vi.mocked(mockActivities.getTodosByTaskActivity).mockResolvedValue([
        { id: '1', title: 'A', status: 'completed', priority: 'high' },
        { id: '2', title: 'B', status: 'completed', priority: 'medium' },
      ]);
      vi.mocked(mockActivities.checkTodosCompletionActivity).mockResolvedValue(true);

      const result = await ensurePlanCompleteness(
        { workspacePath: '/proj', agentWorkspacePath: '/ws', taskId: 't1', maxIterations: 2 },
        mockActivities
      );

      expect(result.allComplete).toBe(true);
      expect(result.completedCount).toBe(2);
      expect(result.totalCount).toBe(2);
      expect(result.iterations).toBe(1);
      expect(mockActivities.getAgentResponseActivity).not.toHaveBeenCalled();
    });

    it('calls agent when todos incomplete then re-checks and returns complete', async () => {
      vi.mocked(mockActivities.getTodosByTaskActivity)
        .mockResolvedValueOnce([
          { id: '1', title: 'A', status: 'completed', priority: 'high' },
          { id: '2', title: 'B', status: 'pending', priority: 'medium' },
        ])
        .mockResolvedValueOnce([
          { id: '1', title: 'A', status: 'completed', priority: 'high' },
          { id: '2', title: 'B', status: 'completed', priority: 'medium' },
        ]);
      vi.mocked(mockActivities.checkTodosCompletionActivity)
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true);
      vi.mocked(mockActivities.getAgentResponseActivity).mockImplementation(async (prompt: string) => {
        expect(prompt).toContain('incomplete');
        expect(prompt).toContain('B');
        return { text: 'Done' };
      });

      const result = await ensurePlanCompleteness(
        { workspacePath: '/proj', agentWorkspacePath: '/ws', taskId: 't1', maxIterations: 2 },
        mockActivities
      );

      expect(result.allComplete).toBe(true);
      expect(result.completedCount).toBe(2);
      expect(result.totalCount).toBe(2);
      expect(result.iterations).toBe(2);
      expect(mockActivities.getAgentResponseActivity).toHaveBeenCalledTimes(1);
    });

    it('returns allComplete false when max iterations reached and still incomplete', async () => {
      vi.mocked(mockActivities.getTodosByTaskActivity).mockResolvedValue([
        { id: '1', title: 'A', status: 'pending', priority: 'high' },
      ]);
      vi.mocked(mockActivities.checkTodosCompletionActivity).mockResolvedValue(false);
      vi.mocked(mockActivities.getAgentResponseActivity).mockResolvedValue({ text: 'Tried' });

      const result = await ensurePlanCompleteness(
        { workspacePath: '/proj', agentWorkspacePath: '/ws', taskId: 't1', maxIterations: 2 },
        mockActivities
      );

      expect(result.allComplete).toBe(false);
      expect(result.iterations).toBe(2);
      expect(mockActivities.getAgentResponseActivity).toHaveBeenCalledTimes(1);
    });
  });
});
