/**
 * Unit Tests for Context Pack Service
 * Tests context bundle creation for agent runs
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../task.service.js', () => ({ taskService: { getTask: vi.fn() } }));
vi.mock('../knowledge-base.service.js', () => ({
  knowledgeBaseService: {
    searchEntriesWithTrace: vi.fn(),
    addEntry: vi.fn(),
  },
}));
vi.mock('../error-tracking.service.js', () => ({
  errorTrackingService: { getPreventionContext: vi.fn() },
}));
vi.mock('../../utils/token-budget.js', () => ({
  countTokens: vi.fn((t: string) => (t ? Math.ceil(t.length / 4) : 0)),
  truncateToTokens: vi.fn((t: string, _max: number) => t || ''),
  TOKEN_BUDGETS: {
    task: 400,
    projectContext: 200,
    files: 150,
    knowledge: 800,
    errorPrevention: 400,
    testPlan: 100,
    outputFormat: 100,
  },
}));

import { taskService } from '../task.service.js';
import { knowledgeBaseService } from '../knowledge-base.service.js';
import { errorTrackingService } from '../error-tracking.service.js';
import {
  contextPackService,
  ContextPackBudgets,
  ContextPackInput,
  ContextPack,
  BuildContextPackResult,
} from '../context-pack.service.js';

describe('Context Pack Service', () => {
  describe('ContextPackBudgets', () => {
    it('should have all budget fields', () => {
      const budgets: ContextPackBudgets = {
        task: 1800,
        projectContext: 1800,
        files: 1000,
        knowledge: 4500,
        errorPrevention: 2200,
        testPlan: 1200,
        outputFormat: 800,
      };

      expect(budgets.task).toBe(1800);
      expect(budgets.projectContext).toBe(1800);
      expect(budgets.files).toBe(1000);
      expect(budgets.knowledge).toBe(4500);
      expect(budgets.errorPrevention).toBe(2200);
      expect(budgets.testPlan).toBe(1200);
      expect(budgets.outputFormat).toBe(800);
    });

    it('should have reasonable budget limits', () => {
      const budgets: ContextPackBudgets = {
        task: 1800,
        projectContext: 1800,
        files: 1000,
        knowledge: 4500,
        errorPrevention: 2200,
        testPlan: 1200,
        outputFormat: 800,
      };

      const totalBudget = Object.values(budgets).reduce((sum, val) => sum + val, 0);
      expect(totalBudget).toBeLessThan(15000); // Reasonable total
    });
  });

  describe('ContextPackInput', () => {
    it('should have required input fields', () => {
      const input: ContextPackInput = {
        workspacePath: '/path/to/workspace',
        taskId: 'task-123',
        agentId: 'agent-456',
      };

      expect(input.workspacePath).toBe('/path/to/workspace');
      expect(input.taskId).toBe('task-123');
      expect(input.agentId).toBe('agent-456');
    });

    it('should support optional fields', () => {
      const input: ContextPackInput = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        agentId: 'agent-1',
        agentType: 'main',
        agentName: 'Main Agent',
        basePrompt: 'You are a helpful agent',
        budgets: {
          task: 2000,
          knowledge: 5000,
        },
      };

      expect(input.agentType).toBe('main');
      expect(input.agentName).toBe('Main Agent');
      expect(input.basePrompt).toBeDefined();
      expect(input.budgets).toBeDefined();
    });

    it('should support partial budgets', () => {
      const input: ContextPackInput = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        agentId: 'agent-1',
        budgets: {
          task: 2000,
          knowledge: 5000,
          // Other budgets use defaults
        },
      };

      expect(input.budgets?.task).toBe(2000);
      expect(input.budgets?.knowledge).toBe(5000);
    });
  });

  describe('ContextPack', () => {
    it('should have complete pack structure', () => {
      const pack: ContextPack = {
        version: 1,
        taskId: 'task-123',
        agentId: 'agent-456',
        createdAt: new Date().toISOString(),
        sections: {
          task: 'Task description...',
          projectContext: 'Project context...',
          files: 'File list...',
          knowledge: 'Knowledge entries...',
          errorPrevention: 'Error prevention tips...',
          testPlan: 'Test plan...',
          outputFormat: 'Output format...',
        },
        selectedKnowledgeEntryIds: ['entry-1', 'entry-2'],
      };

      expect(pack.version).toBe(1);
      expect(pack.taskId).toBe('task-123');
      expect(pack.agentId).toBe('agent-456');
      expect(pack.sections).toBeDefined();
      expect(pack.selectedKnowledgeEntryIds).toHaveLength(2);
    });

    it('should have all required sections', () => {
      const pack: ContextPack = {
        version: 1,
        taskId: 'task-1',
        agentId: 'agent-1',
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
        selectedKnowledgeEntryIds: [],
      };

      const sections = pack.sections;
      expect(sections.task).toBeDefined();
      expect(sections.projectContext).toBeDefined();
      expect(sections.files).toBeDefined();
      expect(sections.knowledge).toBeDefined();
      expect(sections.errorPrevention).toBeDefined();
      expect(sections.testPlan).toBeDefined();
      expect(sections.outputFormat).toBeDefined();
    });

    it('should support empty knowledge entries', () => {
      const pack: ContextPack = {
        version: 1,
        taskId: 'task-1',
        agentId: 'agent-1',
        createdAt: new Date().toISOString(),
        sections: {
          task: 'Task',
          projectContext: 'Context',
          files: 'Files',
          knowledge: '',
          errorPrevention: 'Errors',
          testPlan: 'Tests',
          outputFormat: 'Output',
        },
        selectedKnowledgeEntryIds: [],
      };

      expect(pack.selectedKnowledgeEntryIds).toHaveLength(0);
      expect(pack.sections.knowledge).toBe('');
    });

    it('should support multiple knowledge entries', () => {
      const pack: ContextPack = {
        version: 1,
        taskId: 'task-1',
        agentId: 'agent-1',
        createdAt: new Date().toISOString(),
        sections: {
          task: 'Task',
          projectContext: 'Context',
          files: 'Files',
          knowledge: 'Entry 1\nEntry 2\nEntry 3',
          errorPrevention: 'Errors',
          testPlan: 'Tests',
          outputFormat: 'Output',
        },
        selectedKnowledgeEntryIds: ['entry-1', 'entry-2', 'entry-3'],
      };

      expect(pack.selectedKnowledgeEntryIds).toHaveLength(3);
    });
  });

  describe('BuildContextPackResult', () => {
    it('should return pack and prompt', () => {
      const result: BuildContextPackResult = {
        pack: {
          version: 1,
          taskId: 'task-1',
          agentId: 'agent-1',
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
          selectedKnowledgeEntryIds: [],
        },
        prompt: 'Combined prompt text...',
      };

      expect(result.pack).toBeDefined();
      expect(result.prompt).toBeDefined();
      expect(typeof result.prompt).toBe('string');
    });

    it('should have non-empty prompt', () => {
      const result: BuildContextPackResult = {
        pack: {
          version: 1,
          taskId: 'task-1',
          agentId: 'agent-1',
          createdAt: new Date().toISOString(),
          sections: {
            task: 'Implement feature X',
            projectContext: 'React TypeScript project',
            files: 'src/components/Feature.tsx',
            knowledge: 'Use hooks for state',
            errorPrevention: 'Validate props',
            testPlan: 'Add unit tests',
            outputFormat: 'TypeScript code',
          },
          selectedKnowledgeEntryIds: ['kb-1'],
        },
        prompt: 'Task: Implement feature X\nContext: React TypeScript project...',
      };

      expect(result.prompt.length).toBeGreaterThan(0);
    });
  });

  describe('Budget calculations', () => {
    it('should validate budget totals', () => {
      const budgets: ContextPackBudgets = {
        task: 1800,
        projectContext: 1800,
        files: 1000,
        knowledge: 4500,
        errorPrevention: 2200,
        testPlan: 1200,
        outputFormat: 800,
      };

      const total = Object.values(budgets).reduce((sum, val) => sum + val, 0);
      expect(total).toBe(13300);
    });

    it('should allow budget customization', () => {
      const defaultBudgets: ContextPackBudgets = {
        task: 1800,
        projectContext: 1800,
        files: 1000,
        knowledge: 4500,
        errorPrevention: 2200,
        testPlan: 1200,
        outputFormat: 800,
      };

      const customBudgets: Partial<ContextPackBudgets> = {
        task: 2500,
        knowledge: 6000,
      };

      expect(customBudgets.task).toBeGreaterThan(defaultBudgets.task);
      expect(customBudgets.knowledge).toBeGreaterThan(defaultBudgets.knowledge);
    });
  });

  describe('Version tracking', () => {
    it('should use version 1', () => {
      const pack: ContextPack = {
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
      };

      expect(pack.version).toBe(1);
    });
  });

  describe('buildContextPack', () => {
    const mockTask = {
      id: 'task-1',
      projectId: 'proj-1',
      title: 'Add tests',
      description: 'Add unit tests for X',
      state: 'open',
      filesToModify: ['src/foo.ts'],
      filesToRead: ['src/bar.ts'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      githubItemId: null,
      githubIssueNumber: null,
    };

    const mockKbEntry = {
      id: 'kb-1',
      projectId: 'proj-1',
      taskId: 'task-1',
      agentId: 'agent-1',
      contentType: 'documentation' as const,
      content: { note: 'Use pattern X' },
      metadata: {},
      createdAt: new Date(Date.now() - 86400000),
    };

    beforeEach(() => {
      vi.mocked(taskService.getTask).mockResolvedValue(mockTask as any);
      vi.mocked(knowledgeBaseService.searchEntriesWithTrace).mockResolvedValue({
        entries: [mockKbEntry as any],
        retrievalEventId: 'retrieval-1',
      });
      vi.mocked(errorTrackingService.getPreventionContext).mockResolvedValue('Avoid null checks.');
      vi.mocked(knowledgeBaseService.addEntry).mockResolvedValue(undefined);
    });

    it('should throw when task not found', async () => {
      vi.mocked(taskService.getTask).mockResolvedValue(null);
      await expect(
        contextPackService.buildContextPack({
          workspacePath: '/ws',
          taskId: 'task-1',
          agentId: 'agent-1',
        })
      ).rejects.toThrow('Task not found: task-1');
    });

    it('should return pack and prompt with sections', async () => {
      const result = await contextPackService.buildContextPack({
        workspacePath: '/ws',
        taskId: 'task-1',
        agentId: 'agent-1',
        agentType: 'backend',
        agentName: 'Backend Agent',
      });

      expect(result.pack.version).toBe(1);
      expect(result.pack.taskId).toBe('task-1');
      expect(result.pack.agentId).toBe('agent-1');
      expect(result.pack.sections.task).toBeDefined();
      expect(result.pack.sections.projectContext).toContain('Backend Agent');
      expect(result.pack.sections.files).toBeDefined();
      expect(result.pack.sections.knowledge).toBeDefined();
      expect(result.pack.sections.errorPrevention).toBeDefined();
      expect(result.pack.sections.testPlan).toBeDefined();
      expect(result.pack.sections.outputFormat).toBeDefined();
      expect(result.pack.selectedKnowledgeEntryIds).toEqual(['kb-1']);
      expect(result.prompt).toContain('=== TASK ===');
      expect(result.prompt).toContain('=== PROJECT CONTEXT ===');
      expect(result.promptTokens).toBeGreaterThanOrEqual(0);
    });

    it('should use basePrompt when provided', async () => {
      const result = await contextPackService.buildContextPack({
        workspacePath: '/ws',
        taskId: 'task-1',
        agentId: 'agent-1',
        basePrompt: 'Custom prompt text',
      });

      expect(result.pack.sections.task).toContain('Custom prompt text');
    });

    it('should call knowledgeBaseService.searchEntriesWithTrace with task context', async () => {
      await contextPackService.buildContextPack({
        workspacePath: '/ws',
        taskId: 'task-1',
        agentId: 'agent-1',
      });

      expect(knowledgeBaseService.searchEntriesWithTrace).toHaveBeenCalledWith(
        '/ws',
        expect.stringContaining('Add tests'),
        expect.objectContaining({
          taskId: 'task-1',
          agentId: 'agent-1',
          scopeType: 'project',
          timeWindowDays: 90,
        })
      );
    });

    it('should continue when addEntry fails (non-fatal)', async () => {
      vi.mocked(knowledgeBaseService.addEntry).mockRejectedValue(new Error('DB error'));
      const result = await contextPackService.buildContextPack({
        workspacePath: '/ws',
        taskId: 'task-1',
        agentId: 'agent-1',
      });
      expect(result.pack).toBeDefined();
      expect(result.prompt).toBeDefined();
    });

    it('handles knowledge entry with non-stringifiable content (safeStringify fallback)', async () => {
      const circular: Record<string, unknown> = { id: 'circ' };
      circular.self = circular;
      vi.mocked(knowledgeBaseService.searchEntriesWithTrace).mockResolvedValue({
        entries: [
          {
            id: 'kb-circ',
            projectId: 'proj-1',
            taskId: 'task-1',
            agentId: 'agent-1',
            contentType: 'documentation',
            content: circular,
            metadata: null,
            createdAt: new Date(Date.now() - 86400000),
          },
        ],
        retrievalEventId: 'ret-1',
      });
      const result = await contextPackService.buildContextPack({
        workspacePath: '/ws',
        taskId: 'task-1',
        agentId: 'agent-1',
      });
      expect(result.pack.sections.knowledge).toBeDefined();
      expect(result.pack.selectedKnowledgeEntryIds).toContain('kb-circ');
    });

    it('should include file hints in sections when task has files', async () => {
      const result = await contextPackService.buildContextPack({
        workspacePath: '/ws',
        taskId: 'task-1',
        agentId: 'agent-1',
      });
      expect(result.pack.sections.files).toContain('src/foo.ts');
      expect(result.pack.sections.files).toContain('src/bar.ts');
    });
  });
});
