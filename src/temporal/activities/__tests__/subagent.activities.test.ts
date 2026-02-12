/**
 * Unit Tests for Subagent Activities
 * Tests subagent creation and execution
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { subagentService, SubagentConfig } from '../../../services/subagent.service';
import { cursorAgentService } from '../../../services/cursor-agent.service';
import { Task } from '../../../database/repositories/task.repository';

// Mock dependencies
vi.mock('../../../services/subagent.service', () => ({
  subagentService: {
    shouldUseSubagents: vi.fn(),
    createSubagentConfigs: vi.fn(),
    loadFileBasedSubagentConfigs: vi.fn().mockResolvedValue([]),
    mergeSubagentConfigs: vi.fn((taskConfigs: unknown[]) => taskConfigs),
    buildPromptWithSubagents: vi.fn(),
    parseSubagentResults: vi.fn(),
    mergeSubagentResults: vi.fn(),
  },
}));

vi.mock('../../../services/cursor-agent.service', () => ({
  cursorAgentService: {
    spawnAgentAndCollectResponse: vi.fn(),
  },
}));

// Import after mocks
import {
  createSubagentsActivity,
  executeSubagentsActivity,
} from '../subagent.activities';

describe('Subagent Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockTask: Task = {
    id: 'task-1',
    projectId: 'proj-1',
    title: 'Complex task',
    description: 'Requires multiple specializations',
    state: 'ready',
    filesToModify: ['file1.ts', 'file2.ts', 'file3.ts'],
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

  describe('createSubagentsActivity', () => {
    it('should create subagents when task is complex', async () => {
      const mockConfigs: SubagentConfig[] = [
        { name: 'research', specialization: 'research', prompt: 'Research prompt' },
        { name: 'implement', specialization: 'implementation', prompt: 'Implement prompt' },
      ];

      vi.mocked(subagentService.shouldUseSubagents).mockReturnValue(true);
      vi.mocked(subagentService.createSubagentConfigs).mockReturnValue(mockConfigs);

      const result = await createSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
      });

      expect(subagentService.shouldUseSubagents).toHaveBeenCalledWith(mockTask, 5);
      expect(subagentService.createSubagentConfigs).toHaveBeenCalledWith(mockTask);
      expect(result.shouldUseSubagents).toBe(true);
      expect(result.subagentConfigs).toEqual(mockConfigs);
    });

    it('should not create subagents for simple tasks', async () => {
      vi.mocked(subagentService.shouldUseSubagents).mockReturnValue(false);

      const result = await createSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
      });

      expect(subagentService.shouldUseSubagents).toHaveBeenCalled();
      expect(subagentService.createSubagentConfigs).not.toHaveBeenCalled();
      expect(result.shouldUseSubagents).toBe(false);
      expect(result.subagentConfigs).toEqual([]);
    });

    it('should respect custom complexity threshold', async () => {
      vi.mocked(subagentService.shouldUseSubagents).mockReturnValue(false);

      await createSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
        complexityThreshold: 10,
      });

      expect(subagentService.shouldUseSubagents).toHaveBeenCalledWith(mockTask, 10);
    });

    it('should use default threshold if not provided', async () => {
      vi.mocked(subagentService.shouldUseSubagents).mockReturnValue(false);

      await createSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
      });

      expect(subagentService.shouldUseSubagents).toHaveBeenCalledWith(mockTask, 5);
    });

    it('should return empty configs when not using subagents', async () => {
      vi.mocked(subagentService.shouldUseSubagents).mockReturnValue(false);

      const result = await createSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
      });

      expect(result.subagentConfigs).toHaveLength(0);
    });
  });

  describe('executeSubagentsActivity', () => {
    const mockConfigs: SubagentConfig[] = [
      { name: 'research', specialization: 'research', prompt: 'Research' },
    ];

    it('should execute subagents successfully', async () => {
      const mockMainOutput = 'Main agent output';
      const mockSubagentResults = [
        { subagentName: 'research', output: 'Research findings', success: true },
      ];
      const mockMergedOutput = 'Merged output';

      vi.mocked(subagentService.buildPromptWithSubagents).mockReturnValue('Enhanced prompt');
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse).mockResolvedValue(mockMainOutput);
      vi.mocked(subagentService.parseSubagentResults).mockReturnValue(mockSubagentResults);
      vi.mocked(subagentService.mergeSubagentResults).mockReturnValue(mockMergedOutput);

      const result = await executeSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
        basePrompt: 'Base prompt',
        subagentConfigs: mockConfigs,
      });

      expect(subagentService.buildPromptWithSubagents).toHaveBeenCalledWith(
        'Base prompt',
        mockConfigs,
        '/workspace'
      );
      expect(cursorAgentService.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        'Enhanced prompt',
        '/workspace',
        expect.objectContaining({
          taskId: 'task-1',
          subagentConfigs: mockConfigs,
          timeout: 600000, // 10 minutes
        })
      );
      expect(result.mainAgentOutput).toBe(mockMainOutput);
      expect(result.subagentResults).toEqual(mockSubagentResults);
      expect(result.mergedOutput).toContain(mockMergedOutput);
      expect(result.mergedOutput).toContain('## Critic Merge');
    });

    it('should handle response object with text property', async () => {
      vi.mocked(subagentService.buildPromptWithSubagents).mockReturnValue('Enhanced prompt');
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse).mockResolvedValue({
        text: 'Response text',
      } as any);
      vi.mocked(subagentService.parseSubagentResults).mockReturnValue([]);
      vi.mocked(subagentService.mergeSubagentResults).mockReturnValue('Merged');

      const result = await executeSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
        basePrompt: 'Base',
        subagentConfigs: mockConfigs,
      });

      expect(result.mainAgentOutput).toBe('Response text');
    });

    it('should pass task ID to agent service', async () => {
      vi.mocked(subagentService.buildPromptWithSubagents).mockReturnValue('Enhanced');
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse).mockResolvedValue('Output');
      vi.mocked(subagentService.parseSubagentResults).mockReturnValue([]);
      vi.mocked(subagentService.mergeSubagentResults).mockReturnValue('Merged');

      await executeSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
        basePrompt: 'Base',
        subagentConfigs: mockConfigs,
      });

      expect(cursorAgentService.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        expect.objectContaining({ taskId: 'task-1' })
      );
    });

    it('should use 10 minute timeout', async () => {
      vi.mocked(subagentService.buildPromptWithSubagents).mockReturnValue('Enhanced');
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse).mockResolvedValue('Output');
      vi.mocked(subagentService.parseSubagentResults).mockReturnValue([]);
      vi.mocked(subagentService.mergeSubagentResults).mockReturnValue('Merged');

      await executeSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
        basePrompt: 'Base',
        subagentConfigs: mockConfigs,
      });

      expect(cursorAgentService.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        expect.objectContaining({ timeout: 600000 })
      );
    });

    it('should parse and merge subagent results', async () => {
      const mockMainOutput = 'Main output';
      const mockResults = [
        { subagentName: 'research', output: 'Findings', success: true },
      ];

      vi.mocked(subagentService.buildPromptWithSubagents).mockReturnValue('Enhanced');
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse).mockResolvedValue(mockMainOutput);
      vi.mocked(subagentService.parseSubagentResults).mockReturnValue(mockResults);
      vi.mocked(subagentService.mergeSubagentResults).mockReturnValue('Merged');

      await executeSubagentsActivity({
        workspacePath: '/workspace',
        task: mockTask,
        basePrompt: 'Base',
        subagentConfigs: mockConfigs,
      });

      expect(subagentService.parseSubagentResults).toHaveBeenCalledWith(mockMainOutput);
      expect(subagentService.mergeSubagentResults).toHaveBeenCalledWith(
        mockMainOutput,
        mockResults
      );
    });
  });
});
