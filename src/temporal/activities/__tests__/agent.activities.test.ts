/**
 * Unit Tests for Agent Activities
 * Tests agent spawning and matching activities
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { cursorAgentService } from '../../../services/cursor-agent.service';
import { agentRuntimeRouter } from '../../../services/agent-runtime-router.service';
import { agentService } from '../../../services/agent.service';
import * as workspacePathUtil from '../../../utils/workspace-path';
import { Task } from '../../../database/repositories/task.repository';

// Mock cursor service (used by spawnAgentActivity directly)
vi.mock('../../../services/cursor-agent.service', () => ({
  cursorAgentService: {
    spawnAgent: vi.fn(),
    spawnAgentAndCollectResponse: vi.fn(),
  },
}));

// Mock agentRuntimeRouter (used by getAgentResponseActivity)
vi.mock('../../../services/agent-runtime-router.service', () => ({
  agentRuntimeRouter: {
    spawnAgentAndCollectResponse: vi.fn(),
  },
}));

vi.mock('../../../services/agent.service', () => ({
  agentService: {
    matchAgentToTask: vi.fn(),
  },
}));

vi.mock('../../../utils/workspace-path', () => ({
  mapWorkspacePath: vi.fn((path) => path),
}));

// Import after mocks
import {
  spawnAgentActivity,
  getAgentResponseActivity,
  matchAgentToTaskActivity,
  runVerifyViaAgentActivity,
} from '../agent.activities';

describe('Agent Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('spawnAgentActivity', () => {
    it('should spawn agent successfully', async () => {
      const mockProcess = { pid: 12345 };
      vi.mocked(cursorAgentService.spawnAgent).mockResolvedValue({
        sessionId: 'session-abc',
        process: mockProcess as any,
      });

      const result = await spawnAgentActivity('Test prompt', '/workspace');

      expect(cursorAgentService.spawnAgent).toHaveBeenCalledWith(
        'Test prompt',
        '/workspace',
        {}
      );
      expect(result.sessionId).toBe('session-abc');
      expect(result.processId).toBe(12345);
    });

    it('should handle resume session', async () => {
      vi.mocked(cursorAgentService.spawnAgent).mockResolvedValue({
        sessionId: 'session-abc',
        process: { pid: 12345 } as any,
      });

      await spawnAgentActivity('Prompt', '/workspace', {
        resumeSessionId: 'old-session',
      });

      expect(cursorAgentService.spawnAgent).toHaveBeenCalledWith(
        'Prompt',
        '/workspace',
        { resumeSessionId: 'old-session' }
      );
    });

    it('should handle mode option', async () => {
      vi.mocked(cursorAgentService.spawnAgent).mockResolvedValue({
        sessionId: 'session-abc',
        process: { pid: 12345 } as any,
      });

      await spawnAgentActivity('Prompt', '/workspace', { mode: 'plan' });

      expect(cursorAgentService.spawnAgent).toHaveBeenCalledWith(
        'Prompt',
        '/workspace',
        { mode: 'plan' }
      );
    });

    it('should throw error on spawn failure', async () => {
      vi.mocked(cursorAgentService.spawnAgent).mockRejectedValue(
        new Error('Spawn failed')
      );

      await expect(
        spawnAgentActivity('Prompt', '/workspace')
      ).rejects.toThrow('Failed to spawn agent: Spawn failed');
    });

    it('should handle process without PID', async () => {
      vi.mocked(cursorAgentService.spawnAgent).mockResolvedValue({
        sessionId: 'session-abc',
        process: {} as any,
      });

      const result = await spawnAgentActivity('Prompt', '/workspace');

      expect(result.processId).toBe(0);
    });

    it('should handle null session ID', async () => {
      vi.mocked(cursorAgentService.spawnAgent).mockResolvedValue({
        sessionId: null,
        process: { pid: 12345 } as any,
      });

      const result = await spawnAgentActivity('Prompt', '/workspace');

      expect(result.sessionId).toBeNull();
    });
  });

  describe('getAgentResponseActivity', () => {
    it('should get agent response successfully', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
        'Agent response text'
      );

      const result = await getAgentResponseActivity('Test prompt', '/workspace');

      expect(agentRuntimeRouter.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        'Test prompt',
        '/workspace',
        expect.objectContaining({ taskId: undefined })
      );
      expect(result).toBe('Agent response text');
    });

    it('should handle response object with text property', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue({
        text: 'Response from object',
      } as any);

      const result = await getAgentResponseActivity('Prompt', '/workspace');

      expect(result).toBe('Response from object');
    });

    it('should return sessionId when present from agent stream', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue({
        text: 'Plan from agent',
        sessionId: 'stream-session-123',
      } as any);

      const result = await getAgentResponseActivity('Prompt', '/workspace');

      expect(typeof result).toBe('object');
      expect(result).toHaveProperty('text', 'Plan from agent');
      expect(result).toHaveProperty('sessionId', 'stream-session-123');
    });

    it('should pass timeout option', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
        'Response'
      );

      await getAgentResponseActivity('Prompt', '/workspace', { timeout: 60000 });

      expect(agentRuntimeRouter.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        'Prompt',
        '/workspace',
        expect.objectContaining({ timeout: 60000 })
      );
    });

    it('should pass mode option', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
        'Response'
      );

      await getAgentResponseActivity('Prompt', '/workspace', { mode: 'ask' });

      expect(agentRuntimeRouter.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        'Prompt',
        '/workspace',
        expect.objectContaining({ mode: 'ask' })
      );
    });

    it('should pass task ID option', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
        'Response'
      );

      await getAgentResponseActivity('Prompt', '/workspace', { taskId: 'task-123' });

      expect(agentRuntimeRouter.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        'Prompt',
        '/workspace',
        expect.objectContaining({ taskId: 'task-123' })
      );
    });

    it('should pass modelStage as stage to router', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue(
        'Response'
      );

      await getAgentResponseActivity('Prompt', '/workspace', { modelStage: 'coding' });

      expect(agentRuntimeRouter.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        'Prompt',
        '/workspace',
        expect.objectContaining({ stage: 'coding' })
      );
    });

    it('should throw error on response failure', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockRejectedValue(
        new Error('Response collection failed')
      );

      await expect(
        getAgentResponseActivity('Prompt', '/workspace')
      ).rejects.toThrow('Failed to get agent response: Response collection failed');
    });
  });

  describe('matchAgentToTaskActivity', () => {
    const mockTask: Task = {
      id: 'task-1',
      projectId: 'proj-1',
      title: 'Implement feature',
      description: 'Add TypeScript feature',
      state: 'ready',
      filesToModify: ['file1.ts', 'file2.ts'],
      filesToRead: [],
      filesToIgnore: [],
      dependencies: [],
      blockers: [],
      githubItemId: null,
      githubIssueNumber: null,
      priority: null,
      assignedAgent: null,
      workspacePath: null,
      sessionId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should match agent to task successfully', async () => {
      const mockAgent = {
        id: 'agent-1',
        name: 'Main Agent',
        type: 'main',
      };

      vi.mocked(agentService.matchAgentToTask).mockResolvedValue({
        agent: mockAgent,
        score: 8,
        reason: 'Best match for TypeScript',
      });

      const result = await matchAgentToTaskActivity('/workspace', mockTask);

      expect(agentService.matchAgentToTask).toHaveBeenCalledWith('/workspace', mockTask);
      expect(result.agentId).toBe('agent-1');
      expect(result.score).toBe(8);
      expect(result.reason).toBe('Best match for TypeScript');
      expect(result.agent).toEqual(mockAgent);
    });

    it('should handle no agent match', async () => {
      vi.mocked(agentService.matchAgentToTask).mockResolvedValue({
        agent: null,
        score: 0,
        reason: 'No suitable agent found',
      });

      const result = await matchAgentToTaskActivity('/workspace', mockTask);

      expect(result.agentId).toBeNull();
      expect(result.score).toBe(0);
      expect(result.reason).toBe('No suitable agent found');
      expect(result.agent).toBeUndefined();
    });

    it('should map workspace path', async () => {
      vi.mocked(workspacePathUtil.mapWorkspacePath).mockReturnValue('/mapped/workspace');
      vi.mocked(agentService.matchAgentToTask).mockResolvedValue({
        agent: { id: 'agent-1', name: 'Agent', type: 'main' },
        score: 5,
        reason: 'Match',
      });

      await matchAgentToTaskActivity('/original/workspace', mockTask);

      expect(workspacePathUtil.mapWorkspacePath).toHaveBeenCalledWith('/original/workspace');
      expect(agentService.matchAgentToTask).toHaveBeenCalledWith('/mapped/workspace', mockTask);
    });

    it('should throw error on matching failure', async () => {
      vi.mocked(agentService.matchAgentToTask).mockRejectedValue(
        new Error('Matching failed')
      );

      await expect(
        matchAgentToTaskActivity('/workspace', mockTask)
      ).rejects.toThrow('Failed to match agent: Matching failed');
    });

    it('should handle agent without id', async () => {
      vi.mocked(agentService.matchAgentToTask).mockResolvedValue({
        agent: { name: 'Agent', type: 'main' } as any,
        score: 5,
        reason: 'Match',
      });

      const result = await matchAgentToTaskActivity('/workspace', mockTask);

      expect(result.agentId).toBeNull();
    });

    it('should handle high score match', async () => {
      vi.mocked(agentService.matchAgentToTask).mockResolvedValue({
        agent: { id: 'agent-1', name: 'Specialist', type: 'subagent' },
        score: 10,
        reason: 'Perfect match',
      });

      const result = await matchAgentToTaskActivity('/workspace', mockTask);

      expect(result.score).toBe(10);
      expect(result.reason).toBe('Perfect match');
    });

    it('should handle low score match', async () => {
      vi.mocked(agentService.matchAgentToTask).mockResolvedValue({
        agent: { id: 'agent-1', name: 'Generic', type: 'main' },
        score: 2,
        reason: 'Weak match',
      });

      const result = await matchAgentToTaskActivity('/workspace', mockTask);

      expect(result.score).toBe(2);
      expect(result.agentId).toBe('agent-1');
    });
  });

  describe('runVerifyViaAgentActivity', () => {
    it('should use customPrompt when provided', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue({
        text: 'VERIFY_SUCCESS',
      });

      await runVerifyViaAgentActivity({
        workspacePath: '/ws',
        customPrompt: 'Run build and test, then reply VERIFY_SUCCESS or VERIFY_FAILED.',
      });

      expect(agentRuntimeRouter.spawnAgentAndCollectResponse).toHaveBeenCalledTimes(1);
      expect(agentRuntimeRouter.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        'Run build and test, then reply VERIFY_SUCCESS or VERIFY_FAILED.',
        '/ws',
        expect.any(Object)
      );
    });

    it('should use default prompt when customPrompt is not provided', async () => {
      vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mockResolvedValue({
        text: 'VERIFY_SUCCESS',
      });

      await runVerifyViaAgentActivity({
        workspacePath: '/ws',
      });

      expect(agentRuntimeRouter.spawnAgentAndCollectResponse).toHaveBeenCalledTimes(1);
      const usedPrompt = vi.mocked(agentRuntimeRouter.spawnAgentAndCollectResponse).mock.calls[0][0];
      expect(usedPrompt).toContain('Your job: ensure this project is in a good state');
      expect(usedPrompt).toContain('VERIFY_SUCCESS');
    });
  });
});
