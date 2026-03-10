/**
 * Unit tests for domain validation (real cases).
 */

import { describe, it, expect } from 'vitest';
import {
  isValidTodoStatus,
  isValidTodoPriority,
  validateTodoTitle,
} from '../validation.js';

describe('domain/validation', () => {
  describe('isValidTodoStatus', () => {
    it('returns true for valid statuses', () => {
      expect(isValidTodoStatus('pending')).toBe(true);
      expect(isValidTodoStatus('in_progress')).toBe(true);
      expect(isValidTodoStatus('completed')).toBe(true);
      expect(isValidTodoStatus('blocked')).toBe(true);
    });

    it('returns false for invalid statuses', () => {
      expect(isValidTodoStatus('')).toBe(false);
      expect(isValidTodoStatus('done')).toBe(false);
      expect(isValidTodoStatus('PENDING')).toBe(false);
      expect(isValidTodoStatus('in progress')).toBe(false);
    });
  });

  describe('isValidTodoPriority', () => {
    it('returns true for valid priorities', () => {
      expect(isValidTodoPriority('critical')).toBe(true);
      expect(isValidTodoPriority('high')).toBe(true);
      expect(isValidTodoPriority('medium')).toBe(true);
      expect(isValidTodoPriority('low')).toBe(true);
    });

    it('returns false for invalid priorities', () => {
      expect(isValidTodoPriority('')).toBe(false);
      expect(isValidTodoPriority('urgent')).toBe(false);
      expect(isValidTodoPriority('normal')).toBe(false);
    });
  });

  describe('validateTodoTitle', () => {
    it('returns null for valid titles', () => {
      expect(validateTodoTitle('Fix login bug')).toBe(null);
      expect(validateTodoTitle('Add user authentication')).toBe(null);
      expect(validateTodoTitle('   Implement feature X   ')).toBe(null);
      expect(validateTodoTitle('abc')).toBe(null);
    });

    it('returns error when title is required', () => {
      expect(validateTodoTitle('')).toBe('Title is required');
      expect(validateTodoTitle('   ')).toBe('Title must be at least 3 characters');
      // @ts-expect-error test invalid input
      expect(validateTodoTitle(null)).toBe('Title is required');
      // @ts-expect-error test invalid input
      expect(validateTodoTitle(undefined)).toBe('Title is required');
    });

    it('returns error when title too short', () => {
      expect(validateTodoTitle('ab')).toBe('Title must be at least 3 characters');
      expect(validateTodoTitle('a')).toBe('Title must be at least 3 characters');
    });

    it('returns error for bullet-only title', () => {
      expect(validateTodoTitle('-')).toBe('Title cannot be just a bullet');
      expect(validateTodoTitle('*')).toBe('Title cannot be just a bullet');
      expect(validateTodoTitle('- ')).toBe('Title cannot be just a bullet');
    });

    it('returns error for ellipsis-only title', () => {
      expect(validateTodoTitle('...')).toBe('Title cannot be ellipsis only');
      expect(validateTodoTitle('....')).toBe('Title cannot be ellipsis only');
    });

    it('returns error for placeholder-only title', () => {
      expect(validateTodoTitle('etc')).toBe('Title must be meaningful');
      expect(validateTodoTitle('tbd')).toBe('Title must be meaningful');
      expect(validateTodoTitle('todo')).toBe('Title must be meaningful');
      expect(validateTodoTitle('TBD')).toBe('Title must be meaningful');
      expect(validateTodoTitle('TODO')).toBe('Title must be meaningful');
    });
  });
});
