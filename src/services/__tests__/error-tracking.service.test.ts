/**
 * Unit Tests for Error Tracking Service
 * Tests error tracking and prevention
 */

import { describe, it, expect } from 'vitest';
import { AgentError, ErrorPattern } from '../error-tracking.service';

describe('Error Tracking Service', () => {
  describe('AgentError interface', () => {
    it('should have error tracking fields', () => {
      const error: AgentError = {
        id: 'error-123',
        agentId: 'agent-456',
        taskId: 'task-789',
        errorType: 'TypeError',
        errorMessage: 'Cannot read property of undefined',
        errorContext: {
          file: 'src/service.ts',
          function: 'processData',
          code: 'data.map(...)',
        },
        resolution: 'Add null check before accessing property',
        occurredAt: new Date(),
        count: 1,
      };

      expect(error.id).toBe('error-123');
      expect(error.agentId).toBe('agent-456');
      expect(error.taskId).toBe('task-789');
      expect(error.errorType).toBe('TypeError');
      expect(error.count).toBe(1);
    });

    it('should support error without task', () => {
      const error: AgentError = {
        id: 'error-1',
        agentId: 'agent-1',
        taskId: null,
        errorType: 'NetworkError',
        errorMessage: 'Connection timeout',
        errorContext: {},
        occurredAt: new Date(),
        count: 1,
      };

      expect(error.taskId).toBeNull();
    });

    it('should track error count', () => {
      const error: AgentError = {
        id: 'error-recurring',
        agentId: 'agent-1',
        taskId: 'task-1',
        errorType: 'ValidationError',
        errorMessage: 'Invalid input',
        errorContext: {},
        occurredAt: new Date(),
        count: 5,
      };

      expect(error.count).toBe(5);
      expect(error.count).toBeGreaterThan(1);
    });

    it('should capture error context', () => {
      const error: AgentError = {
        id: 'error-1',
        agentId: 'agent-1',
        taskId: 'task-1',
        errorType: 'CommandError',
        errorMessage: 'Command failed',
        errorContext: {
          command: 'npm test',
          exitCode: 1,
          stderr: 'Test failed',
          cwd: '/workspace',
        },
        occurredAt: new Date(),
        count: 1,
      };

      expect(error.errorContext.command).toBe('npm test');
      expect(error.errorContext.exitCode).toBe(1);
    });

    it('should support optional resolution', () => {
      const unresolvedError: AgentError = {
        id: 'error-1',
        agentId: 'agent-1',
        taskId: 'task-1',
        errorType: 'Error',
        errorMessage: 'Unknown error',
        errorContext: {},
        occurredAt: new Date(),
        count: 1,
      };

      const resolvedError: AgentError = {
        ...unresolvedError,
        id: 'error-2',
        resolution: 'Update dependency version',
      };

      expect(unresolvedError.resolution).toBeUndefined();
      expect(resolvedError.resolution).toBeDefined();
    });
  });

  describe('ErrorPattern interface', () => {
    it('should define error pattern', () => {
      const pattern: ErrorPattern = {
        pattern: 'Cannot read property .* of undefined',
        errorType: 'TypeError',
        commonCause: 'Accessing property on null/undefined object',
        prevention: 'Add null checks or use optional chaining',
        examples: [
          'Cannot read property "name" of undefined',
          'Cannot read property "length" of undefined',
        ],
      };

      expect(pattern.pattern).toContain('Cannot read property');
      expect(pattern.errorType).toBe('TypeError');
      expect(pattern.examples).toHaveLength(2);
    });

    it('should provide prevention guidance', () => {
      const pattern: ErrorPattern = {
        pattern: 'ENOENT: no such file or directory',
        errorType: 'FileSystemError',
        commonCause: 'File does not exist',
        prevention: 'Check file existence before reading',
        examples: ['ENOENT: no such file or directory, open "/path/file.txt"'],
      };

      expect(pattern.prevention).toContain('Check file existence');
    });

    it('should include examples', () => {
      const pattern: ErrorPattern = {
        pattern: 'ERR_INVALID_ARG_TYPE',
        errorType: 'ArgumentError',
        commonCause: 'Wrong argument type passed',
        prevention: 'Validate argument types',
        examples: [
          'ERR_INVALID_ARG_TYPE: Expected string but got number',
          'ERR_INVALID_ARG_TYPE: Expected object but got undefined',
        ],
      };

      expect(pattern.examples.length).toBeGreaterThan(0);
      expect(pattern.examples.every(e => e.includes('ERR_INVALID_ARG_TYPE'))).toBe(true);
    });
  });

  describe('Error classification', () => {
    it('should categorize by error type', () => {
      const errorTypes = [
        'TypeError',
        'SyntaxError',
        'ReferenceError',
        'NetworkError',
        'ValidationError',
        'FileSystemError',
      ];

      for (const type of errorTypes) {
        const error: AgentError = {
          id: `error-${type}`,
          agentId: 'agent-1',
          taskId: null,
          errorType: type,
          errorMessage: 'Test error',
          errorContext: {},
          occurredAt: new Date(),
          count: 1,
        };

        expect(error.errorType).toBe(type);
      }
    });

    it('should identify common patterns', () => {
      const patterns: ErrorPattern[] = [
        {
          pattern: 'undefined is not a function',
          errorType: 'TypeError',
          commonCause: 'Function does not exist',
          prevention: 'Check function exists',
          examples: [],
        },
        {
          pattern: 'Maximum call stack size exceeded',
          errorType: 'RangeError',
          commonCause: 'Infinite recursion',
          prevention: 'Add base case to recursion',
          examples: [],
        },
      ];

      expect(patterns).toHaveLength(2);
      expect(patterns[0].errorType).toBe('TypeError');
      expect(patterns[1].errorType).toBe('RangeError');
    });
  });

  describe('Error frequency', () => {
    it('should track recurring errors', () => {
      const errors: AgentError[] = [
        {
          id: 'error-1',
          agentId: 'agent-1',
          taskId: 'task-1',
          errorType: 'ValidationError',
          errorMessage: 'Invalid input',
          errorContext: {},
          occurredAt: new Date('2024-01-01T10:00:00Z'),
          count: 1,
        },
        {
          id: 'error-1',
          agentId: 'agent-1',
          taskId: 'task-1',
          errorType: 'ValidationError',
          errorMessage: 'Invalid input',
          errorContext: {},
          occurredAt: new Date('2024-01-01T10:05:00Z'),
          count: 2,
        },
      ];

      expect(errors[1].count).toBeGreaterThan(errors[0].count);
    });

    it('should identify high-frequency errors', () => {
      const error: AgentError = {
        id: 'error-frequent',
        agentId: 'agent-1',
        taskId: 'task-1',
        errorType: 'NetworkError',
        errorMessage: 'Timeout',
        errorContext: {},
        occurredAt: new Date(),
        count: 10,
      };

      expect(error.count).toBeGreaterThanOrEqual(5);
    });
  });

  describe('Error context', () => {
    it('should capture file context', () => {
      const error: AgentError = {
        id: 'error-1',
        agentId: 'agent-1',
        taskId: 'task-1',
        errorType: 'Error',
        errorMessage: 'Test error',
        errorContext: {
          file: 'src/utils/helper.ts',
          function: 'processData',
          line: 42,
        },
        occurredAt: new Date(),
        count: 1,
      };

      expect(error.errorContext.file).toContain('helper.ts');
      expect(error.errorContext.line).toBe(42);
    });

    it('should capture command context', () => {
      const error: AgentError = {
        id: 'error-1',
        agentId: 'agent-1',
        taskId: 'task-1',
        errorType: 'CommandError',
        errorMessage: 'Command failed',
        errorContext: {
          command: 'git push origin main',
          exitCode: 1,
          stderr: 'Permission denied',
        },
        occurredAt: new Date(),
        count: 1,
      };

      expect(error.errorContext.command).toBe('git push origin main');
      expect(error.errorContext.exitCode).toBe(1);
    });
  });

  describe('Error resolution', () => {
    it('should provide resolution steps', () => {
      const error: AgentError = {
        id: 'error-1',
        agentId: 'agent-1',
        taskId: 'task-1',
        errorType: 'TypeError',
        errorMessage: 'Cannot read property',
        errorContext: {},
        resolution: 'Use optional chaining: obj?.property',
        occurredAt: new Date(),
        count: 1,
      };

      expect(error.resolution).toContain('optional chaining');
    });

    it('should track resolved vs unresolved', () => {
      const errors: AgentError[] = [
        {
          id: 'error-1',
          agentId: 'agent-1',
          taskId: 'task-1',
          errorType: 'Error',
          errorMessage: 'Error 1',
          errorContext: {},
          resolution: 'Fixed',
          occurredAt: new Date(),
          count: 1,
        },
        {
          id: 'error-2',
          agentId: 'agent-1',
          taskId: 'task-1',
          errorType: 'Error',
          errorMessage: 'Error 2',
          errorContext: {},
          occurredAt: new Date(),
          count: 1,
        },
      ];

      const resolved = errors.filter(e => e.resolution);
      const unresolved = errors.filter(e => !e.resolution);

      expect(resolved).toHaveLength(1);
      expect(unresolved).toHaveLength(1);
    });
  });
});
