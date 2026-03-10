/**
 * Domain validation (Phase 3)
 * Pure validation functions for business rules. No I/O.
 */

import type { TodoStatus, TodoPriority } from './todo/types.js';

export function isValidTodoStatus(s: string): s is TodoStatus {
  return ['pending', 'in_progress', 'completed', 'blocked'].includes(s);
}

export function isValidTodoPriority(p: string): p is TodoPriority {
  return ['critical', 'high', 'medium', 'low'].includes(p);
}

/**
 * Validate todo title for creation/update.
 * Returns error message or null if valid.
 */
export function validateTodoTitle(title: string): string | null {
  if (!title || typeof title !== 'string') return 'Title is required';
  const t = title.trim();
  if (/^[-*]\s*$/.test(t)) return 'Title cannot be just a bullet';
  if (/^\.\.\.+$/.test(t)) return 'Title cannot be ellipsis only';
  if (/^(etc\.?|tbd|todo)$/i.test(t)) return 'Title must be meaningful';
  if (t.length < 3) return 'Title must be at least 3 characters';
  return null;
}
