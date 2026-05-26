/**
 * Domain: Todo concept
 * Shared types and invariants. No DB or I/O.
 */

export type TodoStatus = 'pending' | 'in_progress' | 'completed' | 'blocked';
export type TodoPriority = 'critical' | 'high' | 'medium' | 'low';

export const TODO_STATUSES: TodoStatus[] = ['pending', 'in_progress', 'completed', 'blocked'];
export const TODO_PRIORITIES: TodoPriority[] = ['critical', 'high', 'medium', 'low'];

export interface TodoEntity {
  id: string;
  taskId: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TodoStatus;
  priority: TodoPriority;
  orderIndex: number;
  assignedAgent: string | null;
  workspacePath: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}
