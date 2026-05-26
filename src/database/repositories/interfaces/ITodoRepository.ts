/**
 * Todo Repository Interface
 * Defines contract for todo data access operations
 */

import { IRepository, ISoftDeletableRepository } from './IRepository.js';
import { ISpecification } from '../specifications/ISpecification.js';

/**
 * Todo status enum
 */
export type TodoStatus = 'pending' | 'in_progress' | 'completed' | 'blocked';

/**
 * Todo priority enum
 */
export type TodoPriority = 'critical' | 'high' | 'medium' | 'low';

/**
 * Todo entity interface
 */
export interface Todo {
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

/**
 * Todo with dependencies
 */
export interface TodoWithDependencies extends Todo {
  dependencies: Todo[];
  dependents: Todo[];
}

/**
 * Create todo input
 */
export interface CreateTodoInput {
  id?: string;
  taskId: string;
  projectId: string;
  title: string;
  description?: string | null;
  status?: TodoStatus;
  priority?: TodoPriority;
  orderIndex?: number;
  assignedAgent?: string | null;
  workspacePath?: string | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * Update todo input
 */
export interface UpdateTodoInput {
  title?: string;
  description?: string | null;
  status?: TodoStatus;
  priority?: TodoPriority;
  orderIndex?: number;
  assignedAgent?: string | null;
  workspacePath?: string | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * Todo statistics
 */
export interface TodoStatistics {
  total: number;
  byStatus: Record<TodoStatus, number>;
  byPriority: Record<TodoPriority, number>;
  avgCompletionTime: number | null;
}

/**
 * Todo repository interface
 */
export interface ITodoRepository extends IRepository<Todo, string> {
  /**
   * Find todos by task ID
   */
  findByTaskId(taskId: string): Promise<Todo[]>;

  /**
   * Find todos by project ID
   */
  findByProjectId(projectId: string): Promise<Todo[]>;

  /**
   * Find todos by status
   */
  findByStatus(status: TodoStatus): Promise<Todo[]>;

  /**
   * Find todos by priority
   */
  findByPriority(priority: TodoPriority): Promise<Todo[]>;

  /**
   * Find todos by assigned agent
   */
  findByAgent(agentId: string): Promise<Todo[]>;

  /**
   * Find todos using specification pattern
   */
  findBySpecification(spec: ISpecification<Todo>): Promise<Todo[]>;

  /**
   * Find pending todos (not started)
   */
  findPending(): Promise<Todo[]>;

  /**
   * Find in-progress todos
   */
  findInProgress(): Promise<Todo[]>;

  /**
   * Find completed todos
   */
  findCompleted(): Promise<Todo[]>;

  /**
   * Find blocked todos
   */
  findBlocked(): Promise<Todo[]>;

  /**
   * Find todos with dependencies
   */
  findWithDependencies(id: string): Promise<TodoWithDependencies | null>;

  /**
   * Update todo status
   */
  updateStatus(id: string, status: TodoStatus): Promise<Todo | null>;

  /**
   * Update todo priority
   */
  updatePriority(id: string, priority: TodoPriority): Promise<Todo | null>;

  /**
   * Mark todo as completed
   */
  markCompleted(id: string): Promise<Todo | null>;

  /**
   * Mark todo as blocked
   */
  markBlocked(id: string): Promise<Todo | null>;

  /**
   * Reorder todos
   */
  reorder(ids: string[]): Promise<void>;

  /**
   * Get todo statistics
   */
  getStatistics(projectId?: string): Promise<TodoStatistics>;

  /**
   * Count todos by status
   */
  countByStatus(status: TodoStatus): Promise<number>;

  /**
   * Count todos by priority
   */
  countByPriority(priority: TodoPriority): Promise<number>;

  /**
   * Get next available order index for task
   */
  getNextOrderIndex(taskId: string): Promise<number>;

  /**
   * Add dependency between todos
   */
  addDependency(todoId: string, dependsOnId: string): Promise<void>;

  /**
   * Remove dependency between todos
   */
  removeDependency(todoId: string, dependsOnId: string): Promise<void>;

  /**
   * Get todo dependencies
   */
  getDependencies(todoId: string): Promise<Todo[]>;

  /**
   * Get todos that depend on this todo
   */
  getDependents(todoId: string): Promise<Todo[]>;

  /**
   * Check if todo has circular dependencies
   */
  hasCircularDependency(todoId: string, dependsOnId: string): Promise<boolean>;
}
