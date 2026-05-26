/**
 * Unit Tests for Validation Activities
 * Tests validation logic for tasks, code, and state transitions
 */

import { describe, it, expect } from 'vitest';
import {
  validateTaskActivity,
  validateStateTransitionActivity,
} from '../validation.activities';

describe('Validation Activities', () => {
  describe('validateTaskActivity', () => {
    it('should validate task with all required fields', async () => {
      const task = {
        id: 'task-123',
        title: 'Implement feature',
        state: 'in_progress',
      };

      const result = await validateTaskActivity(task);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject task without ID', async () => {
      const task = {
        title: 'Implement feature',
        state: 'in_progress',
      };

      const result = await validateTaskActivity(task);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Task ID is required');
    });

    it('should reject task without title', async () => {
      const task = {
        id: 'task-123',
        state: 'in_progress',
      };

      const result = await validateTaskActivity(task);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Task title is required');
    });

    it('should reject task with empty title', async () => {
      const task = {
        id: 'task-123',
        title: '   ',
        state: 'in_progress',
      };

      const result = await validateTaskActivity(task);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Task title is required');
    });

    it('should reject task without state', async () => {
      const task = {
        id: 'task-123',
        title: 'Implement feature',
      };

      const result = await validateTaskActivity(task);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Task state is required');
    });

    it('should reject task with invalid state', async () => {
      const task = {
        id: 'task-123',
        title: 'Implement feature',
        state: 'invalid_state',
      };

      const result = await validateTaskActivity(task);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Invalid task state: invalid_state');
    });

    it('should accept all valid states', async () => {
      const validStates = ['backlog', 'ready', 'in_progress', 'testing', 'done', 'blocked', 'review'];

      for (const state of validStates) {
        const task = {
          id: 'task-123',
          title: 'Implement feature',
          state,
        };

        const result = await validateTaskActivity(task);
        expect(result.valid).toBe(true);
      }
    });

    it('should collect multiple errors', async () => {
      const task = {
        state: 'invalid_state',
      };

      const result = await validateTaskActivity(task);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(2);
      expect(result.errors).toContain('Task ID is required');
      expect(result.errors).toContain('Task title is required');
    });
  });

  describe('validateStateTransitionActivity', () => {
    it('should allow valid transition from backlog to ready', async () => {
      const result = await validateStateTransitionActivity('backlog', 'ready');

      expect(result.valid).toBe(true);
      expect(result.reason).toBeUndefined();
    });

    it('should allow valid transition from ready to in_progress', async () => {
      const result = await validateStateTransitionActivity('ready', 'in_progress');

      expect(result.valid).toBe(true);
    });

    it('should allow valid transition from in_progress to testing', async () => {
      const result = await validateStateTransitionActivity('in_progress', 'testing');

      expect(result.valid).toBe(true);
    });

    it('should allow valid transition from testing to done', async () => {
      const result = await validateStateTransitionActivity('testing', 'done');

      expect(result.valid).toBe(true);
    });

    it('should reject invalid transition from done to in_progress', async () => {
      const result = await validateStateTransitionActivity('done', 'in_progress');

      expect(result.valid).toBe(false);
      expect(result.reason).toContain('Cannot transition from done to in_progress');
    });

    it('should reject invalid transition from backlog to testing', async () => {
      const result = await validateStateTransitionActivity('backlog', 'testing');

      expect(result.valid).toBe(false);
      expect(result.reason).toBeDefined();
    });

    it('should allow backward transition from in_progress to ready', async () => {
      const result = await validateStateTransitionActivity('in_progress', 'ready');

      expect(result.valid).toBe(true);
    });

    it('should allow transition to blocked from various states', async () => {
      const states = ['backlog', 'ready', 'in_progress', 'testing'];

      for (const state of states) {
        const result = await validateStateTransitionActivity(state, 'blocked');
        expect(result.valid).toBe(true);
      }
    });

    it('should allow transition from blocked to ready', async () => {
      const result = await validateStateTransitionActivity('blocked', 'ready');

      expect(result.valid).toBe(true);
    });

    it('should allow transition from blocked to backlog', async () => {
      const result = await validateStateTransitionActivity('blocked', 'backlog');

      expect(result.valid).toBe(true);
    });

    it('should allow review to done transition', async () => {
      const result = await validateStateTransitionActivity('review', 'done');

      expect(result.valid).toBe(true);
    });

    it('should allow review to in_progress transition', async () => {
      const result = await validateStateTransitionActivity('review', 'in_progress');

      expect(result.valid).toBe(true);
    });

    it('should reject transition from done (terminal state)', async () => {
      const result = await validateStateTransitionActivity('done', 'backlog');

      expect(result.valid).toBe(false);
      expect(result.reason).toContain('Cannot transition from done');
    });

    it('should show allowed transitions in error message', async () => {
      const result = await validateStateTransitionActivity('backlog', 'done');

      expect(result.valid).toBe(false);
      expect(result.reason).toContain('Allowed transitions');
      expect(result.reason).toContain('ready');
      expect(result.reason).toContain('blocked');
    });

    it('should handle unknown current state', async () => {
      const result = await validateStateTransitionActivity('unknown_state', 'ready');

      expect(result.valid).toBe(false);
      expect(result.reason).toBeDefined();
    });

    it('should reject transition to same state (backlog to backlog)', async () => {
      // Note: backlog doesn't allow transition to itself
      const result = await validateStateTransitionActivity('backlog', 'backlog');

      expect(result.valid).toBe(false);
    });

    describe('all state transitions', () => {
      const transitions = {
        backlog: ['ready', 'blocked'],
        ready: ['in_progress', 'backlog', 'blocked'],
        in_progress: ['testing', 'ready', 'blocked'],
        testing: ['done', 'in_progress', 'blocked'],
        done: [],
        blocked: ['ready', 'backlog'],
        review: ['done', 'in_progress'],
      };

      Object.entries(transitions).forEach(([currentState, allowedStates]) => {
        it(`should validate all transitions from ${currentState}`, async () => {
          for (const newState of allowedStates) {
            const result = await validateStateTransitionActivity(currentState, newState);
            expect(result.valid).toBe(true);
          }
        });
      });
    });
  });
});
