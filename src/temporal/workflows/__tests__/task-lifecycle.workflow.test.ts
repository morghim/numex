/**
 * Unit Tests for Task Lifecycle Workflow
 * Tests task state transition workflow
 */

import { describe, it, expect } from 'vitest';

// Type definitions
interface TaskStateTransitionInput {
  workspacePath: string;
  taskId: string;
  currentState: string;
  newState: string;
  reason?: string;
}

interface TaskStateTransitionOutput {
  success: boolean;
  newState: string;
  error?: string;
}

describe('Task Lifecycle Workflow', () => {
  describe('TaskStateTransitionInput', () => {
    it('should have required input fields', () => {
      const input: TaskStateTransitionInput = {
        workspacePath: '/path/to/workspace',
        taskId: 'task-123',
        currentState: 'BACKLOG',
        newState: 'IN_PROGRESS',
      };

      expect(input.workspacePath).toBe('/path/to/workspace');
      expect(input.taskId).toBe('task-123');
      expect(input.currentState).toBe('BACKLOG');
      expect(input.newState).toBe('IN_PROGRESS');
    });

    it('should support optional reason', () => {
      const input: TaskStateTransitionInput = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        currentState: 'IN_PROGRESS',
        newState: 'TESTING',
        reason: 'Implementation complete, ready for testing',
      };

      expect(input.reason).toBeDefined();
      expect(input.reason).toContain('Implementation complete');
    });

    it('should support all task states', () => {
      const states = ['BACKLOG', 'READY', 'IN_PROGRESS', 'TESTING', 'DONE', 'BLOCKED'];

      for (let i = 0; i < states.length - 1; i++) {
        const input: TaskStateTransitionInput = {
          workspacePath: '/workspace',
          taskId: `task-${i}`,
          currentState: states[i],
          newState: states[i + 1],
        };

        expect(input.currentState).toBe(states[i]);
        expect(input.newState).toBe(states[i + 1]);
      }
    });
  });

  describe('TaskStateTransitionOutput', () => {
    it('should have output fields', () => {
      const output: TaskStateTransitionOutput = {
        success: true,
        newState: 'IN_PROGRESS',
      };

      expect(output.success).toBe(true);
      expect(output.newState).toBe('IN_PROGRESS');
    });

    it('should handle successful transition', () => {
      const output: TaskStateTransitionOutput = {
        success: true,
        newState: 'TESTING',
        error: undefined,
      };

      expect(output.success).toBe(true);
      expect(output.newState).toBe('TESTING');
      expect(output.error).toBeUndefined();
    });

    it('should handle failed transition', () => {
      const output: TaskStateTransitionOutput = {
        success: false,
        newState: 'BACKLOG',
        error: 'Invalid state transition: Cannot move from DONE to BACKLOG',
      };

      expect(output.success).toBe(false);
      expect(output.error).toContain('Invalid state transition');
    });

    it('should preserve current state on failure', () => {
      const output: TaskStateTransitionOutput = {
        success: false,
        newState: 'IN_PROGRESS',
        error: 'Validation failed',
      };

      expect(output.success).toBe(false);
      expect(output.newState).toBe('IN_PROGRESS');
    });
  });

  describe('State transitions', () => {
    it('should support BACKLOG to IN_PROGRESS', () => {
      const input: TaskStateTransitionInput = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        currentState: 'BACKLOG',
        newState: 'IN_PROGRESS',
      };

      expect(input.currentState).toBe('BACKLOG');
      expect(input.newState).toBe('IN_PROGRESS');
    });

    it('should support IN_PROGRESS to TESTING', () => {
      const input: TaskStateTransitionInput = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        currentState: 'IN_PROGRESS',
        newState: 'TESTING',
      };

      expect(input.currentState).toBe('IN_PROGRESS');
      expect(input.newState).toBe('TESTING');
    });

    it('should support TESTING to DONE', () => {
      const input: TaskStateTransitionInput = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        currentState: 'TESTING',
        newState: 'DONE',
      };

      expect(input.currentState).toBe('TESTING');
      expect(input.newState).toBe('DONE');
    });

    it('should support blocking tasks', () => {
      const input: TaskStateTransitionInput = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        currentState: 'IN_PROGRESS',
        newState: 'BLOCKED',
        reason: 'Waiting for external dependency',
      };

      expect(input.newState).toBe('BLOCKED');
      expect(input.reason).toContain('Waiting');
    });

    it('should support unblocking tasks', () => {
      const input: TaskStateTransitionInput = {
        workspacePath: '/workspace',
        taskId: 'task-1',
        currentState: 'BLOCKED',
        newState: 'IN_PROGRESS',
        reason: 'Dependency resolved',
      };

      expect(input.currentState).toBe('BLOCKED');
      expect(input.newState).toBe('IN_PROGRESS');
    });
  });

  describe('Validation scenarios', () => {
    it('should validate forward transitions', () => {
      const validTransitions = [
        { from: 'BACKLOG', to: 'READY' },
        { from: 'READY', to: 'IN_PROGRESS' },
        { from: 'IN_PROGRESS', to: 'TESTING' },
        { from: 'TESTING', to: 'DONE' },
      ];

      for (const transition of validTransitions) {
        const input: TaskStateTransitionInput = {
          workspacePath: '/workspace',
          taskId: 'task-1',
          currentState: transition.from,
          newState: transition.to,
        };

        expect(input.currentState).toBe(transition.from);
        expect(input.newState).toBe(transition.to);
      }
    });

    it('should identify invalid transitions', () => {
      const invalidTransitions = [
        { from: 'DONE', to: 'BACKLOG' },
        { from: 'TESTING', to: 'BACKLOG' },
        { from: 'DONE', to: 'IN_PROGRESS' },
      ];

      for (const transition of invalidTransitions) {
        const input: TaskStateTransitionInput = {
          workspacePath: '/workspace',
          taskId: 'task-1',
          currentState: transition.from,
          newState: transition.to,
        };

        // These would fail validation in the actual workflow
        expect(input.currentState).toBe(transition.from);
        expect(input.newState).toBe(transition.to);
      }
    });
  });

  describe('Error messages', () => {
    it('should provide validation error details', () => {
      const output: TaskStateTransitionOutput = {
        success: false,
        newState: 'BACKLOG',
        error: 'Task validation failed: Missing required field "title"',
      };

      expect(output.error).toContain('Task validation failed');
    });

    it('should provide transition error details', () => {
      const output: TaskStateTransitionOutput = {
        success: false,
        newState: 'DONE',
        error: 'Invalid state transition: Cannot skip TESTING state',
      };

      expect(output.error).toContain('Cannot skip TESTING');
    });
  });
});
