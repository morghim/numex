/**
 * Unit tests for domain todo types (constants and type guards).
 */

import { describe, it, expect } from 'vitest';
import {
  TODO_STATUSES,
  TODO_PRIORITIES,
  type TodoStatus,
  type TodoPriority,
} from '../todo/types.js';

describe('domain/todo/types', () => {
  describe('TODO_STATUSES', () => {
    it('contains exactly the four allowed statuses', () => {
      expect(TODO_STATUSES).toEqual(['pending', 'in_progress', 'completed', 'blocked']);
    });

    it('each value is a valid TodoStatus', () => {
      const statuses: TodoStatus[] = TODO_STATUSES;
      expect(statuses).toHaveLength(4);
    });
  });

  describe('TODO_PRIORITIES', () => {
    it('contains exactly the four allowed priorities', () => {
      expect(TODO_PRIORITIES).toEqual(['critical', 'high', 'medium', 'low']);
    });

    it('each value is a valid TodoPriority', () => {
      const priorities: TodoPriority[] = TODO_PRIORITIES;
      expect(priorities).toHaveLength(4);
    });
  });
});
