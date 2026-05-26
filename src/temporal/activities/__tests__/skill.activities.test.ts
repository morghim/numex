/**
 * Unit Tests for Skill Activities
 * Tests skill discovery and matching activities
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { skillService } from '../../../services/skill.service';
import { Task } from '../../../database/repositories/task.repository';

// Mock skill service
vi.mock('../../../services/skill.service', () => ({
  skillService: {
    discoverSkills: vi.fn(),
    matchSkillsToTask: vi.fn(),
    composeSkills: vi.fn(),
    applySkill: vi.fn((skill) => `Skill: ${skill?.name || 'unknown'}`),
  },
}));

// Import after mocks
import {
  discoverSkillsActivity,
  matchSkillsToTaskActivity,
  applySkillsToPromptActivity,
} from '../skill.activities';

describe('Skill Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('discoverSkillsActivity', () => {
    it('should discover skills in workspace', async () => {
      const mockSkills = [
        { name: 'TypeScript', description: 'TS development' },
        { name: 'React', description: 'React components' },
      ];

      vi.mocked(skillService.discoverSkills).mockResolvedValue(mockSkills);

      const result = await discoverSkillsActivity({ workspacePath: '/workspace' });

      expect(skillService.discoverSkills).toHaveBeenCalledWith('/workspace');
      expect(result).toEqual(mockSkills);
      expect(result).toHaveLength(2);
    });

    it('should return empty array when no skills found', async () => {
      vi.mocked(skillService.discoverSkills).mockResolvedValue([]);

      const result = await discoverSkillsActivity({ workspacePath: '/workspace' });

      expect(result).toEqual([]);
    });

    it('should handle different workspace paths', async () => {
      vi.mocked(skillService.discoverSkills).mockResolvedValue([]);

      await discoverSkillsActivity({ workspacePath: '/custom/path' });

      expect(skillService.discoverSkills).toHaveBeenCalledWith('/custom/path');
    });
  });

  describe('matchSkillsToTaskActivity', () => {
    const mockTask: Task = {
      id: 'task-1',
      projectId: 'proj-1',
      title: 'Implement TypeScript feature',
      description: 'Add TypeScript type definitions',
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

    it('should match skills to task', async () => {
      const mockSkills = [
        { name: 'TypeScript', description: 'TS development', instructions: [] },
      ];
      const mockMatches = [
        { skill: mockSkills[0], score: 8, reasons: ['Title contains TypeScript'] },
      ];

      vi.mocked(skillService.discoverSkills).mockResolvedValue(mockSkills);
      vi.mocked(skillService.matchSkillsToTask).mockReturnValue(mockMatches);

      const result = await matchSkillsToTaskActivity({
        workspacePath: '/workspace',
        task: mockTask,
      });

      expect(skillService.discoverSkills).toHaveBeenCalledWith('/workspace');
      expect(skillService.matchSkillsToTask).toHaveBeenCalledWith(
        mockSkills,
        mockTask.title,
        mockTask.description,
        {
          taskType: mockTask.state,
          files: [],
          framework: undefined,
        }
      );
      expect(result.matchedSkills).toEqual(mockMatches);
    });

    it('should filter to high-score matches only', async () => {
      const mockSkills = [
        { name: 'Skill1', instructions: [] },
        { name: 'Skill2', instructions: [] },
        { name: 'Skill3', instructions: [] },
      ];
      const mockMatches = [
        { skill: mockSkills[0], score: 8, reasons: ['High match'] },
        { skill: mockSkills[1], score: 3, reasons: ['Low match'] },
        { skill: mockSkills[2], score: 6, reasons: ['Medium match'] },
      ];

      vi.mocked(skillService.discoverSkills).mockResolvedValue(mockSkills);
      vi.mocked(skillService.matchSkillsToTask).mockReturnValue(mockMatches);

      const result = await matchSkillsToTaskActivity({
        workspacePath: '/workspace',
        task: mockTask,
      });

      // Should filter to score >= 5
      expect(result.matchedSkills).toHaveLength(2);
      expect(result.matchedSkills.every((m) => m.score >= 5)).toBe(true);
    });

    it('should return empty when no high-score matches', async () => {
      const mockSkills = [{ name: 'Skill1', instructions: [] }];
      const mockMatches = [
        { skill: mockSkills[0], score: 2, reasons: ['Low match'] },
      ];

      vi.mocked(skillService.discoverSkills).mockResolvedValue(mockSkills);
      vi.mocked(skillService.matchSkillsToTask).mockReturnValue(mockMatches);

      const result = await matchSkillsToTaskActivity({
        workspacePath: '/workspace',
        task: mockTask,
      });

      expect(result.matchedSkills).toHaveLength(0);
    });

    it('should handle task without description', async () => {
      const taskNoDesc: Task = {
        ...mockTask,
        description: null,
      };

      vi.mocked(skillService.discoverSkills).mockResolvedValue([]);
      vi.mocked(skillService.matchSkillsToTask).mockReturnValue([]);

      await matchSkillsToTaskActivity({
        workspacePath: '/workspace',
        task: taskNoDesc,
      });

      expect(skillService.matchSkillsToTask).toHaveBeenCalledWith(
        [],
        taskNoDesc.title,
        undefined,
        {
          taskType: taskNoDesc.state,
          files: [],
          framework: undefined,
        }
      );
    });
  });

  describe('applySkillsToPromptActivity', () => {
    it('should apply skills to base prompt', async () => {
      const mockSkills = [
        {
          name: 'TypeScript',
          description: 'TS dev',
          instructions: ['Use strict types', 'Follow conventions'],
        },
      ];
      const mockMatches = [
        { skill: mockSkills[0], score: 8, reasons: ['Match'] },
      ];

      vi.mocked(skillService.discoverSkills).mockResolvedValue(mockSkills);
      vi.mocked(skillService.matchSkillsToTask).mockReturnValue(mockMatches);
      vi.mocked(skillService.composeSkills).mockReturnValue(mockSkills[0]);

      const mockTask: Task = {
        id: 'task-1',
        projectId: 'proj-1',
        title: 'Add TypeScript',
        description: 'Add types',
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

      const result = await applySkillsToPromptActivity(
        '/workspace',
        'Base prompt here',
        mockTask
      );

      expect(result).toContain('Base prompt here');
      expect(skillService.discoverSkills).toHaveBeenCalled();
      expect(skillService.matchSkillsToTask).toHaveBeenCalled();
    });

    it('should return base prompt when no skills match', async () => {
      vi.mocked(skillService.discoverSkills).mockResolvedValue([]);
      vi.mocked(skillService.matchSkillsToTask).mockReturnValue([]);

      const mockTask: Task = {
        id: 'task-1',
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

      const result = await applySkillsToPromptActivity(
        '/workspace',
        'Base prompt',
        mockTask
      );

      expect(result).toContain('Base prompt');
    });
  });
});
