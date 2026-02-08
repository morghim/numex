/**
 * Unit Tests for Learning Activities
 * Tests that activity wrappers call the correct service methods.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the learning loop service
vi.mock('../../../services/learning-loop.service', () => ({
  learningLoopService: {
    recordCompletedTask: vi.fn().mockResolvedValue({ patternDetected: true, skillGenerated: false }),
    recordSkillApplication: vi.fn().mockResolvedValue(undefined),
    recordSkillOutcome: vi.fn().mockResolvedValue(undefined),
    recordReviewFeedback: vi.fn().mockResolvedValue({ ruleGenerated: false }),
    recordBuildFailurePattern: vi.fn().mockResolvedValue({ ruleGenerated: false }),
    captureTaskKnowledge: vi.fn().mockResolvedValue(undefined),
    getActiveAutoSkills: vi.fn().mockResolvedValue([]),
    getActiveAutoRules: vi.fn().mockResolvedValue([]),
    getTaskPatterns: vi.fn().mockResolvedValue([]),
    getPatternStats: vi.fn().mockResolvedValue({
      totalPatterns: 5,
      totalAutoSkills: 2,
      activeAutoSkills: 1,
      totalAutoRules: 3,
      activeAutoRules: 1,
      totalSkillApplications: 10,
      averageEffectiveness: 0.75,
    }),
  },
}));

// Mock workspace path mapper
vi.mock('../../../utils/workspace-path', () => ({
  mapWorkspacePath: vi.fn((p: string) => p),
}));

// Mock logger
vi.mock('../../../utils/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

describe('Learning Activities', () => {
  let activities: any;
  let learningLoopService: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    activities = await import('../learning.activities');
    const svcMod = await import('../../../services/learning-loop.service');
    learningLoopService = svcMod.learningLoopService;
  });

  describe('recordCompletedTaskForLearningActivity', () => {
    it('should call learningLoopService.recordCompletedTask', async () => {
      const task = {
        id: 'task-1',
        title: 'Fix auth bug',
        description: 'Bug in login',
        projectId: 'proj-1',
      };

      const result = await activities.recordCompletedTaskForLearningActivity('/workspace', task);

      expect(learningLoopService.recordCompletedTask).toHaveBeenCalledWith('/workspace', task);
      expect(result).toEqual({ patternDetected: true, skillGenerated: false });
    });
  });

  describe('recordSkillApplicationActivity', () => {
    it('should call learningLoopService.recordSkillApplication', async () => {
      await activities.recordSkillApplicationActivity('/workspace', 'skill-1', 'task-1');
      expect(learningLoopService.recordSkillApplication).toHaveBeenCalledWith('/workspace', 'skill-1', 'task-1');
    });
  });

  describe('recordSkillOutcomeActivity', () => {
    it('should call learningLoopService.recordSkillOutcome with success', async () => {
      await activities.recordSkillOutcomeActivity('/workspace', 'skill-1', 'task-1', true);
      expect(learningLoopService.recordSkillOutcome).toHaveBeenCalledWith('/workspace', 'skill-1', 'task-1', true);
    });

    it('should call learningLoopService.recordSkillOutcome with failure', async () => {
      await activities.recordSkillOutcomeActivity('/workspace', 'skill-1', 'task-1', false);
      expect(learningLoopService.recordSkillOutcome).toHaveBeenCalledWith('/workspace', 'skill-1', 'task-1', false);
    });
  });

  describe('recordReviewFeedbackActivity', () => {
    it('should call learningLoopService.recordReviewFeedback', async () => {
      const feedback = {
        projectId: 'proj-1',
        issueType: 'security',
        description: 'Missing input validation',
        file: 'src/auth.ts',
        severity: 'high',
      };

      const result = await activities.recordReviewFeedbackActivity('/workspace', feedback);

      expect(learningLoopService.recordReviewFeedback).toHaveBeenCalledWith('/workspace', feedback);
      expect(result).toEqual({ ruleGenerated: false });
    });
  });

  describe('recordBuildFailurePatternActivity', () => {
    it('should call learningLoopService.recordBuildFailurePattern', async () => {
      const result = await activities.recordBuildFailurePatternActivity(
        '/workspace',
        'TypeError: Cannot read property...',
        'Added null check',
        'proj-1'
      );

      expect(learningLoopService.recordBuildFailurePattern).toHaveBeenCalledWith(
        '/workspace',
        'TypeError: Cannot read property...',
        'Added null check',
        'proj-1'
      );
      expect(result).toEqual({ ruleGenerated: false });
    });
  });

  describe('captureTaskKnowledgeActivity', () => {
    it('should call learningLoopService.captureTaskKnowledge', async () => {
      const task = { id: 'task-1', title: 'Fix auth bug', projectId: 'proj-1' };
      await activities.captureTaskKnowledgeActivity('/workspace', task, 'Fixed the login bug', ['src/auth.ts']);

      expect(learningLoopService.captureTaskKnowledge).toHaveBeenCalledWith(
        '/workspace',
        task,
        'Fixed the login bug',
        ['src/auth.ts']
      );
    });
  });

  describe('getActiveAutoSkillsActivity', () => {
    it('should call learningLoopService.getActiveAutoSkills', async () => {
      const result = await activities.getActiveAutoSkillsActivity('/workspace');
      expect(learningLoopService.getActiveAutoSkills).toHaveBeenCalledWith('/workspace');
      expect(result).toEqual([]);
    });
  });

  describe('getActiveAutoRulesActivity', () => {
    it('should call learningLoopService.getActiveAutoRules', async () => {
      const result = await activities.getActiveAutoRulesActivity('/workspace', 'proj-1');
      expect(learningLoopService.getActiveAutoRules).toHaveBeenCalledWith('/workspace', 'proj-1');
      expect(result).toEqual([]);
    });
  });

  describe('getPatternStatsActivity', () => {
    it('should return pattern statistics', async () => {
      const result = await activities.getPatternStatsActivity('/workspace');
      expect(learningLoopService.getPatternStats).toHaveBeenCalledWith('/workspace');
      expect(result.totalPatterns).toBe(5);
      expect(result.averageEffectiveness).toBe(0.75);
    });
  });

  describe('error handling', () => {
    it('should throw with descriptive message on service error', async () => {
      learningLoopService.recordCompletedTask.mockRejectedValueOnce(new Error('DB error'));
      const task = { id: 'task-1', title: 'Test', projectId: 'proj-1' };

      await expect(
        activities.recordCompletedTaskForLearningActivity('/workspace', task)
      ).rejects.toThrow('Failed to record task for learning: DB error');
    });
  });
});
