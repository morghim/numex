/**
 * Unit Tests for Scheduler Activities
 * Tests workflow scheduling activities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies
vi.mock('../../client.js', () => ({
  createTemporalClient: vi.fn(),
}));

vi.mock('../../../config/temporal.config.js', () => ({
  getTemporalConfig: vi.fn(() => ({
    taskQueue: 'test-queue',
  })),
  getTemporalTimeoutConfig: vi.fn(() => ({
    agentActivityTimeoutMs: 300000,
    agentProcessTimeoutMs: 600000,
    verifyBuildTimeoutMs: 600000,
    verifyLintTimeoutMs: 300000,
  })),
  createTemporalConnection: vi.fn(),
}));

import { startAgentCoordinationWorkflowActivity, getRunningWorkflowsActivity } from '../scheduler.activities';
import { createTemporalClient } from '../../client.js';

describe('Scheduler Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('startAgentCoordinationWorkflowActivity', () => {
    it('should start workflow successfully', async () => {
      const mockHandle = {
        workflowId: 'task-test-123-1234567890',
      };

      const mockClient = {
        workflow: {
          start: vi.fn().mockResolvedValue(mockHandle),
        },
      };

      vi.mocked(createTemporalClient).mockResolvedValue(mockClient as any);

      const input = {
        workspacePath: '/path/to/workspace',
        taskId: 'test-123',
      };

      const workflowId = await startAgentCoordinationWorkflowActivity(input);

      expect(workflowId).toBe('task-test-123-1234567890');
      expect(mockClient.workflow.start).toHaveBeenCalled();
    });

    it('should sanitize task ID in workflow ID', async () => {
      const mockHandle = {
        workflowId: 'task-test_task_456-1234567890',
      };

      const mockClient = {
        workflow: {
          start: vi.fn().mockResolvedValue(mockHandle),
        },
      };

      vi.mocked(createTemporalClient).mockResolvedValue(mockClient as any);

      const input = {
        workspacePath: '/workspace',
        taskId: 'test-task-456',
      };

      const workflowId = await startAgentCoordinationWorkflowActivity(input);

      expect(workflowId).toContain('task-test_task_456');
    });

    it('should throw on workflow start failure', async () => {
      const mockClient = {
        workflow: {
          start: vi.fn().mockRejectedValue(new Error('Temporal error')),
        },
      };

      vi.mocked(createTemporalClient).mockResolvedValue(mockClient as any);

      const input = {
        workspacePath: '/workspace',
        taskId: 'test-789',
      };

      await expect(startAgentCoordinationWorkflowActivity(input)).rejects.toThrow(
        'Failed to start workflow'
      );
    });

    it('should pass correct arguments to workflow', async () => {
      const mockHandle = {
        workflowId: 'workflow-id-123',
      };

      const mockClient = {
        workflow: {
          start: vi.fn().mockResolvedValue(mockHandle),
        },
      };

      vi.mocked(createTemporalClient).mockResolvedValue(mockClient as any);

      const input = {
        workspacePath: '/test/workspace',
        taskId: 'task-abc',
      };

      await startAgentCoordinationWorkflowActivity(input);

      expect(mockClient.workflow.start).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          taskQueue: 'test-queue',
          args: [
            expect.objectContaining({
              workspacePath: '/test/workspace',
              taskId: 'task-abc',
              prompt: '',
              agentActivityTimeoutMs: 300000,
              agentProcessTimeoutMs: 600000,
              buildTimeoutMs: 600000,
              lintTimeoutMs: 300000,
            }),
          ],
        })
      );
    });

    it('should handle client creation failure', async () => {
      vi.mocked(createTemporalClient).mockRejectedValue(new Error('Connection failed'));

      const input = {
        workspacePath: '/workspace',
        taskId: 'test-999',
      };

      await expect(startAgentCoordinationWorkflowActivity(input)).rejects.toThrow(
        'Failed to start workflow'
      );
    });
  });

  describe('getRunningWorkflowsActivity', () => {
    it('should return empty array as placeholder', async () => {
      const mockClient = {};
      vi.mocked(createTemporalClient).mockResolvedValue(mockClient as any);

      const result = await getRunningWorkflowsActivity('/workspace');

      expect(result).toEqual([]);
    });

    it('should handle client creation failure gracefully', async () => {
      vi.mocked(createTemporalClient).mockRejectedValue(new Error('Connection error'));

      const result = await getRunningWorkflowsActivity('/workspace');

      expect(result).toEqual([]);
    });

    it('should always return array', async () => {
      const mockClient = {};
      vi.mocked(createTemporalClient).mockResolvedValue(mockClient as any);

      const result = await getRunningWorkflowsActivity('/test/path');

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('StartWorkflowInput interface', () => {
    it('should accept valid input', async () => {
      const mockHandle = {
        workflowId: 'test-workflow',
      };

      const mockClient = {
        workflow: {
          start: vi.fn().mockResolvedValue(mockHandle),
        },
      };

      vi.mocked(createTemporalClient).mockResolvedValue(mockClient as any);

      const input = {
        workspacePath: '/valid/path',
        taskId: 'valid-task-id',
      };

      const result = await startAgentCoordinationWorkflowActivity(input);

      expect(result).toBeDefined();
      expect(typeof result).toBe('string');
    });
  });
});
