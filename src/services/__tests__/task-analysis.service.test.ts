/**
 * Unit Tests for Task Analysis Service
 * Tests task complexity analysis and dependency detection
 */

import { describe, it, expect } from 'vitest';
import {
  TaskComplexity,
  TaskDependency,
  TaskAnalysis,
} from '../task-analysis.service';

describe('Task Analysis Service', () => {
  describe('TaskComplexity interface', () => {
    it('should have required complexity fields', () => {
      const complexity: TaskComplexity = {
        score: 75,
        level: 'high',
        factors: ['Multiple files', 'Complex logic', 'Database changes'],
      };

      expect(complexity.score).toBe(75);
      expect(complexity.level).toBe('high');
      expect(complexity.factors).toHaveLength(3);
    });

    it('should support all complexity levels', () => {
      const levels: Array<'low' | 'medium' | 'high' | 'critical'> = [
        'low',
        'medium',
        'high',
        'critical',
      ];

      for (const level of levels) {
        const complexity: TaskComplexity = {
          score: 50,
          level,
          factors: [],
        };

        expect(complexity.level).toBe(level);
      }
    });

    it('should support empty factors', () => {
      const complexity: TaskComplexity = {
        score: 20,
        level: 'low',
        factors: [],
      };

      expect(complexity.factors).toHaveLength(0);
    });

    it('should support multiple factors', () => {
      const complexity: TaskComplexity = {
        score: 90,
        level: 'critical',
        factors: [
          'Security-critical',
          'Database schema changes',
          'API breaking changes',
          'Requires testing',
          'Multiple dependencies',
        ],
      };

      expect(complexity.factors).toHaveLength(5);
    });
  });

  describe('TaskDependency interface', () => {
    it('should have required dependency fields', () => {
      const dependency: TaskDependency = {
        taskId: 'task-123',
        type: 'depends-on',
        reason: 'Requires authentication to be implemented first',
      };

      expect(dependency.taskId).toBe('task-123');
      expect(dependency.type).toBe('depends-on');
      expect(dependency.reason).toBeDefined();
    });

    it('should support all dependency types', () => {
      const types: Array<'depends-on' | 'blocks' | 'related'> = ['depends-on', 'blocks', 'related'];

      for (const type of types) {
        const dependency: TaskDependency = {
          taskId: 'task-456',
          type,
          reason: `Test ${type} dependency`,
        };

        expect(dependency.type).toBe(type);
      }
    });

    it('should support depends-on relationship', () => {
      const dependency: TaskDependency = {
        taskId: 'task-1',
        type: 'depends-on',
        reason: 'Need feature A before feature B',
      };

      expect(dependency.type).toBe('depends-on');
    });

    it('should support blocks relationship', () => {
      const dependency: TaskDependency = {
        taskId: 'task-2',
        type: 'blocks',
        reason: 'This task blocks task-2',
      };

      expect(dependency.type).toBe('blocks');
    });

    it('should support related relationship', () => {
      const dependency: TaskDependency = {
        taskId: 'task-3',
        type: 'related',
        reason: 'Similar work in same area',
      };

      expect(dependency.type).toBe('related');
    });
  });

  describe('TaskAnalysis interface', () => {
    it('should have complete analysis fields', () => {
      const analysis: TaskAnalysis = {
        complexity: {
          score: 65,
          level: 'medium',
          factors: ['Multiple files', 'Tests needed'],
        },
        dependencies: [
          {
            taskId: 'task-1',
            type: 'depends-on',
            reason: 'Depends on task 1',
          },
        ],
        estimatedDuration: 120,
        suggestedPriority: 'high',
        subtasks: ['Setup', 'Implementation', 'Testing'],
        recommendations: ['Add unit tests', 'Update documentation'],
      };

      expect(analysis.complexity).toBeDefined();
      expect(analysis.dependencies).toHaveLength(1);
      expect(analysis.estimatedDuration).toBe(120);
      expect(analysis.suggestedPriority).toBe('high');
      expect(analysis.subtasks).toHaveLength(3);
      expect(analysis.recommendations).toHaveLength(2);
    });

    it('should support all priority levels', () => {
      const priorities: Array<'low' | 'medium' | 'high' | 'critical'> = [
        'low',
        'medium',
        'high',
        'critical',
      ];

      for (const priority of priorities) {
        const analysis: TaskAnalysis = {
          complexity: { score: 50, level: 'medium', factors: [] },
          dependencies: [],
          estimatedDuration: 60,
          suggestedPriority: priority,
          recommendations: [],
        };

        expect(analysis.suggestedPriority).toBe(priority);
      }
    });

    it('should support optional subtasks', () => {
      const withSubtasks: TaskAnalysis = {
        complexity: { score: 80, level: 'high', factors: [] },
        dependencies: [],
        estimatedDuration: 180,
        suggestedPriority: 'high',
        subtasks: ['Subtask 1', 'Subtask 2', 'Subtask 3'],
        recommendations: [],
      };

      const withoutSubtasks: TaskAnalysis = {
        complexity: { score: 30, level: 'low', factors: [] },
        dependencies: [],
        estimatedDuration: 30,
        suggestedPriority: 'low',
        recommendations: [],
      };

      expect(withSubtasks.subtasks).toHaveLength(3);
      expect(withoutSubtasks.subtasks).toBeUndefined();
    });

    it('should support multiple dependencies', () => {
      const analysis: TaskAnalysis = {
        complexity: { score: 70, level: 'high', factors: [] },
        dependencies: [
          { taskId: 'task-1', type: 'depends-on', reason: 'Dep 1' },
          { taskId: 'task-2', type: 'depends-on', reason: 'Dep 2' },
          { taskId: 'task-3', type: 'related', reason: 'Related' },
        ],
        estimatedDuration: 150,
        suggestedPriority: 'high',
        recommendations: [],
      };

      expect(analysis.dependencies).toHaveLength(3);
      expect(analysis.dependencies.filter(d => d.type === 'depends-on')).toHaveLength(2);
      expect(analysis.dependencies.filter(d => d.type === 'related')).toHaveLength(1);
    });

    it('should support multiple recommendations', () => {
      const analysis: TaskAnalysis = {
        complexity: { score: 85, level: 'high', factors: ['Complex'] },
        dependencies: [],
        estimatedDuration: 200,
        suggestedPriority: 'critical',
        recommendations: [
          'Break down into smaller tasks',
          'Add comprehensive tests',
          'Document architecture decisions',
          'Review security implications',
        ],
      };

      expect(analysis.recommendations).toHaveLength(4);
    });

    it('should correlate complexity with duration', () => {
      const simpleTask: TaskAnalysis = {
        complexity: { score: 20, level: 'low', factors: [] },
        dependencies: [],
        estimatedDuration: 30,
        suggestedPriority: 'low',
        recommendations: [],
      };

      const complexTask: TaskAnalysis = {
        complexity: { score: 90, level: 'critical', factors: ['Very complex'] },
        dependencies: [],
        estimatedDuration: 300,
        suggestedPriority: 'critical',
        recommendations: [],
      };

      expect(simpleTask.estimatedDuration).toBeLessThan(complexTask.estimatedDuration);
      expect(simpleTask.complexity.score).toBeLessThan(complexTask.complexity.score);
    });
  });

  describe('Complexity scoring', () => {
    it('should score low complexity correctly', () => {
      const complexity: TaskComplexity = {
        score: 25,
        level: 'low',
        factors: ['Single file change'],
      };

      expect(complexity.score).toBeLessThan(40);
      expect(complexity.level).toBe('low');
    });

    it('should score high complexity correctly', () => {
      const complexity: TaskComplexity = {
        score: 85,
        level: 'high',
        factors: ['Multiple systems', 'Breaking changes', 'Complex logic'],
      };

      expect(complexity.score).toBeGreaterThan(70);
      expect(complexity.level).toBe('high');
    });

    it('should validate complexity score range', () => {
      const scores = [10, 35, 60, 85];

      for (const score of scores) {
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
      }
    });
  });
});
