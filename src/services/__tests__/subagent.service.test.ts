/**
 * Unit Tests for Subagent Service
 * Tests subagent configuration and complexity analysis
 */

import { describe, it, expect } from 'vitest';
import { SubagentService } from '../subagent.service';
import { Task } from '../../database/repositories/task.repository';

describe('SubagentService', () => {
  let service: SubagentService;

  beforeEach(() => {
    service = new SubagentService();
  });

  describe('shouldUseSubagents', () => {
    it('should return true for complex task with many files', () => {
      const task: Task = {
        id: 'task-1',
        projectId: 'proj-1',
        title: 'Complex refactoring',
        description: 'Refactor the entire API layer',
        state: 'ready',
        filesToModify: ['file1.ts', 'file2.ts', 'file3.ts', 'file4.ts'],
        filesToRead: ['readme.md', 'config.ts'],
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

      const result = service.shouldUseSubagents(task, 5);
      expect(result).toBe(true);
    });

    it('should return false for simple task', () => {
      const task: Task = {
        id: 'task-2',
        projectId: 'proj-1',
        title: 'Fix typo',
        description: 'Fix a simple typo in README',
        state: 'ready',
        filesToModify: ['README.md'],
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

      const result = service.shouldUseSubagents(task, 5);
      expect(result).toBe(false);
    });

    it('should count files to modify with higher weight', () => {
      const task: Task = {
        id: 'task-3',
        projectId: 'proj-1',
        title: 'Update files',
        description: 'Update configuration files',
        state: 'ready',
        filesToModify: ['config1.ts', 'config2.ts', 'config3.ts'], // 3 * 2 = 6 points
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

      const result = service.shouldUseSubagents(task, 5);
      expect(result).toBe(true); // Score: 6
    });

    it('should consider task dependencies', () => {
      const task: Task = {
        id: 'task-4',
        projectId: 'proj-1',
        title: 'Dependent task',
        description: 'Task with dependencies',
        state: 'ready',
        filesToModify: ['file.ts'],
        filesToRead: [],
        filesToIgnore: [],
        dependencies: ['dep1', 'dep2', 'dep3'], // 3 * 2 = 6 points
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

      const result = service.shouldUseSubagents(task, 5);
      expect(result).toBe(true); // Score: 2 + 6 = 8
    });

    it('should consider description length', () => {
      const longDescription = 'a'.repeat(1100);
      const task: Task = {
        id: 'task-5',
        projectId: 'proj-1',
        title: 'Complex task',
        description: longDescription, // +3 points
        state: 'ready',
        filesToModify: ['file1.ts'],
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

      const result = service.shouldUseSubagents(task, 5);
      expect(result).toBe(true); // Score: 2 + 3 = 5
    });

    it('should detect multiple specializations from keywords', () => {
      const task: Task = {
        id: 'task-6',
        projectId: 'proj-1',
        title: 'Full stack task',
        description: 'Implement API endpoints, add database migrations, create frontend components, write tests, and deploy',
        state: 'ready',
        filesToModify: [],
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

      const result = service.shouldUseSubagents(task, 5);
      expect(result).toBe(true); // Matches: api, database, frontend, test, deploy
    });

    it('should respect custom threshold', () => {
      const task: Task = {
        id: 'task-7',
        projectId: 'proj-1',
        title: 'Medium task',
        description: 'Medium complexity',
        state: 'ready',
        filesToModify: ['file1.ts', 'file2.ts'], // Score: 4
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

      expect(service.shouldUseSubagents(task, 3)).toBe(true);
      expect(service.shouldUseSubagents(task, 5)).toBe(false);
    });

    it('should handle task with no description', () => {
      const task: Task = {
        id: 'task-8',
        projectId: 'proj-1',
        title: 'Simple task',
        description: null,
        state: 'ready',
        filesToModify: [],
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

      const result = service.shouldUseSubagents(task, 5);
      expect(result).toBe(false);
    });
  });

  describe('createSubagentConfigs', () => {
    it('should create research subagent for investigation tasks', () => {
      const task: Task = {
        id: 'task-9',
        projectId: 'proj-1',
        title: 'Research task',
        description: 'Research and analyze the authentication system',
        state: 'ready',
        filesToModify: [],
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

      const configs = service.createSubagentConfigs(task);

      expect(configs.length).toBeGreaterThan(0);
      const researchAgent = configs.find((c) => c.name === 'research');
      expect(researchAgent).toBeDefined();
      expect(researchAgent?.specialization).toBe('code-research');
    });

    it('should create research subagent for tasks with many files to read', () => {
      const task: Task = {
        id: 'task-10',
        projectId: 'proj-1',
        title: 'Review codebase',
        description: 'Review the codebase',
        state: 'ready',
        filesToModify: [],
        filesToRead: ['file1.ts', 'file2.ts', 'file3.ts', 'file4.ts'],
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

      const configs = service.createSubagentConfigs(task);

      const researchAgent = configs.find((c) => c.name === 'research');
      expect(researchAgent).toBeDefined();
    });

    it('should return empty array for tasks not needing subagents', () => {
      const task: Task = {
        id: 'task-11',
        projectId: 'proj-1',
        title: 'Simple fix',
        description: 'Fix a simple bug',
        state: 'ready',
        filesToModify: ['file.ts'],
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

      const configs = service.createSubagentConfigs(task);

      expect(configs).toHaveLength(0);
    });

    it('should include task title in subagent prompt', () => {
      const task: Task = {
        id: 'task-12',
        projectId: 'proj-1',
        title: 'Investigate authentication',
        description: 'Research the authentication flow',
        state: 'ready',
        filesToModify: [],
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

      const configs = service.createSubagentConfigs(task);

      const researchAgent = configs.find((c) => c.name === 'research');
      expect(researchAgent?.prompt).toContain('Investigate authentication');
    });
  });
});
