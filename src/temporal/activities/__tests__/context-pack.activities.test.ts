/**
 * Unit Tests for Context Pack Activities
 * Tests context pack building activities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies
vi.mock('../../../services/context-pack.service.js', () => ({
  contextPackService: {
    buildContextPack: vi.fn(),
  },
}));

vi.mock('../../../utils/workspace-path.js', () => ({
  mapWorkspacePath: vi.fn((path) => path),
}));

import { buildContextPackActivity } from '../context-pack.activities';
import { contextPackService } from '../../../services/context-pack.service.js';
import { mapWorkspacePath } from '../../../utils/workspace-path.js';

describe('Context Pack Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(mapWorkspacePath).mockImplementation((path) => path);
  });

  describe('buildContextPackActivity', () => {
    it('should build context pack successfully', async () => {
      const mockResult = {
        prompt: 'Complete task prompt with context...',
        pack: {
          version: 1,
          taskId: 'task-123',
          agentId: 'agent-456',
          createdAt: new Date().toISOString(),
          sections: {
            task: 'Task description',
            projectContext: 'Project context',
            files: 'File list',
            knowledge: 'Knowledge base',
            errorPrevention: 'Error tips',
            testPlan: 'Test plan',
            outputFormat: 'Output format',
          },
          selectedKnowledgeEntryIds: ["kb-1", "kb-2"],
          promptTokens: 50,
        },
      };

      vi.mocked(contextPackService.buildContextPack).mockResolvedValue(mockResult);

      const input = {
        workspacePath: '/path/to/workspace',
        taskId: 'task-123',
        agentId: 'agent-456',
      };

      const result = await buildContextPackActivity(input);

      expect(result.prompt).toBe(mockResult.prompt);
      expect(result.pack).toEqual(mockResult.pack);
      expect(contextPackService.buildContextPack).toHaveBeenCalledWith({
        workspacePath: '/path/to/workspace',
        taskId: 'task-123',
        agentId: 'agent-456',
        agentType: undefined,
        agentName: undefined,
        basePrompt: undefined,
      });
    });

    it('should map workspace path', async () => {
      const mockResult = {
        prompt: 'Prompt',
        pack: {
          version: 1,
          taskId: 'task-1',
          agentId: 'agent-1',
          createdAt: new Date().toISOString(),
          sections: {
            task: '',
            projectContext: '',
            files: '',
            knowledge: '',
            errorPrevention: '',
            testPlan: '',
            outputFormat: '',
          },
          selectedKnowledgeEntryIds: [],
        },
      };

      vi.mocked(contextPackService.buildContextPack).mockResolvedValue(mockResult);
      vi.mocked(mapWorkspacePath).mockReturnValue('/mapped/workspace');

      const input = {
        workspacePath: '/original/workspace',
        taskId: 'task-1',
        agentId: 'agent-1',
      };

      await buildContextPackActivity(input);

      expect(mapWorkspacePath).toHaveBeenCalledWith('/original/workspace');
      expect(contextPackService.buildContextPack).toHaveBeenCalledWith(
        expect.objectContaining({
          workspacePath: '/mapped/workspace',
        })
      );
    });

    it('should pass optional agent type', async () => {
      const mockResult = {
        prompt: 'Prompt',
        pack: {
          version: 1,
          taskId: 'task-1',
          agentId: 'agent-1',
          createdAt: new Date().toISOString(),
          sections: {
            task: '',
            projectContext: '',
            files: '',
            knowledge: '',
            errorPrevention: '',
            testPlan: '',
            outputFormat: '',
          },
          selectedKnowledgeEntryIds: [],
        },
      };

      vi.mocked(contextPackService.buildContextPack).mockResolvedValue(mockResult);

      const input = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        agentId: 'agent-1',
        agentType: 'main',
      };

      await buildContextPackActivity(input);

      expect(contextPackService.buildContextPack).toHaveBeenCalledWith(
        expect.objectContaining({
          agentType: 'main',
        })
      );
    });

    it('should pass optional agent name', async () => {
      const mockResult = {
        prompt: 'Prompt',
        pack: {
          version: 1,
          taskId: 'task-1',
          agentId: 'agent-1',
          createdAt: new Date().toISOString(),
          sections: {
            task: '',
            projectContext: '',
            files: '',
            knowledge: '',
            errorPrevention: '',
            testPlan: '',
            outputFormat: '',
          },
          selectedKnowledgeEntryIds: [],
        },
      };

      vi.mocked(contextPackService.buildContextPack).mockResolvedValue(mockResult);

      const input = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        agentId: 'agent-1',
        agentName: 'Main Agent',
      };

      await buildContextPackActivity(input);

      expect(contextPackService.buildContextPack).toHaveBeenCalledWith(
        expect.objectContaining({
          agentName: 'Main Agent',
        })
      );
    });

    it('should pass optional base prompt', async () => {
      const mockResult = {
        prompt: 'Custom base prompt + context',
        pack: {
          version: 1,
          taskId: 'task-1',
          agentId: 'agent-1',
          createdAt: new Date().toISOString(),
          sections: {
            task: '',
            projectContext: '',
            files: '',
            knowledge: '',
            errorPrevention: '',
            testPlan: '',
            outputFormat: '',
          },
          selectedKnowledgeEntryIds: [],
        },
      };

      vi.mocked(contextPackService.buildContextPack).mockResolvedValue(mockResult);

      const input = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        agentId: 'agent-1',
        basePrompt: 'You are a specialized agent for...',
      };

      await buildContextPackActivity(input);

      expect(contextPackService.buildContextPack).toHaveBeenCalledWith(
        expect.objectContaining({
          basePrompt: 'You are a specialized agent for...',
        })
      );
    });

    it('should return both prompt and pack', async () => {
      const mockResult = {
        prompt: 'Final prompt text',
        pack: {
          version: 1,
          taskId: 'task-123',
          agentId: 'agent-456',
          createdAt: new Date().toISOString(),
          sections: {
            task: 'Task',
            projectContext: 'Context',
            files: 'Files',
            knowledge: 'Knowledge',
            errorPrevention: 'Errors',
            testPlan: 'Tests',
            outputFormat: 'Output',
          },
          selectedKnowledgeEntryIds: ['entry-1'],
        },
      };

      vi.mocked(contextPackService.buildContextPack).mockResolvedValue(mockResult);

      const input = {
        workspacePath: '/workspace',
        taskId: 'task-123',
        agentId: 'agent-456',
      };

      const result = await buildContextPackActivity(input);

      expect(result).toHaveProperty('prompt');
      expect(result).toHaveProperty('pack');
      expect(result.prompt).toBe('Final prompt text');
      expect(result.pack.taskId).toBe('task-123');
    });

    it('should handle service errors', async () => {
      vi.mocked(contextPackService.buildContextPack).mockRejectedValue(
        new Error('Context pack build failed')
      );

      const input = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        agentId: 'agent-1',
      };

      await expect(buildContextPackActivity(input)).rejects.toThrow('Context pack build failed');
    });

    it('should include selected knowledge entries', async () => {
      const mockResult = {
        prompt: 'Prompt with knowledge',
        pack: {
          version: 1,
          taskId: 'task-1',
          agentId: 'agent-1',
          createdAt: new Date().toISOString(),
          sections: {
            task: 'Task',
            projectContext: 'Context',
            files: 'Files',
            knowledge: 'KB Entry 1\nKB Entry 2\nKB Entry 3',
            errorPrevention: 'Errors',
            testPlan: 'Tests',
            outputFormat: 'Output',
          },
          selectedKnowledgeEntryIds: ['kb-1', 'kb-2', 'kb-3'],
        },
      };

      vi.mocked(contextPackService.buildContextPack).mockResolvedValue(mockResult);

      const input = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        agentId: 'agent-1',
      };

      const result = await buildContextPackActivity(input);

      expect(result.pack.selectedKnowledgeEntryIds).toHaveLength(3);
    });
  });
});
