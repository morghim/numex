/**
 * Task Repository Interface
 * Defines contract for task data access operations
 */

import { IRepository } from './IRepository.js';
import { ISpecification } from '../specifications/ISpecification.js';

/**
 * Task status enum
 */
export type TaskStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'cancelled';

/**
 * Task entity interface
 */
export interface Task {
  id: string;
  projectId: string;
  issueNumber: number;
  repositoryOwner: string;
  repositoryName: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  workflowId: string | null;
  workflowRunId: string | null;
  assignedAgent: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  errorMessage: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Create task input
 */
export interface CreateTaskInput {
  id?: string;
  projectId: string;
  issueNumber: number;
  repositoryOwner: string;
  repositoryName: string;
  title: string;
  description?: string | null;
  status?: TaskStatus;
  workflowId?: string | null;
  workflowRunId?: string | null;
  assignedAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * Update task input
 */
export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  workflowId?: string | null;
  workflowRunId?: string | null;
  assignedAgent?: string | null;
  startedAt?: Date | null;
  completedAt?: Date | null;
  errorMessage?: string | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * Task repository interface
 */
export interface ITaskRepository extends IRepository<Task, string> {
  /**
   * Find tasks by project ID
   */
  findByProjectId(projectId: string): Promise<Task[]>;

  /**
   * Find task by issue number
   */
  findByIssueNumber(
    owner: string,
    repo: string,
    issueNumber: number
  ): Promise<Task | null>;

  /**
   * Find tasks by repository
   */
  findByRepository(owner: string, repo: string): Promise<Task[]>;

  /**
   * Find tasks by status
   */
  findByStatus(status: TaskStatus): Promise<Task[]>;

  /**
   * Find tasks by assigned agent
   */
  findByAgent(agentId: string): Promise<Task[]>;

  /**
   * Find tasks by workflow ID
   */
  findByWorkflowId(workflowId: string): Promise<Task[]>;

  /**
   * Find tasks using specification pattern
   */
  findBySpecification(spec: ISpecification<Task>): Promise<Task[]>;

  /**
   * Update task status
   */
  updateStatus(id: string, status: TaskStatus): Promise<Task | null>;

  /**
   * Mark task as started
   */
  markStarted(id: string): Promise<Task | null>;

  /**
   * Mark task as completed
   */
  markCompleted(id: string): Promise<Task | null>;

  /**
   * Mark task as failed
   */
  markFailed(id: string, errorMessage: string): Promise<Task | null>;

  /**
   * Count tasks by status
   */
  countByStatus(status: TaskStatus): Promise<number>;

  /**
   * Get active tasks
   */
  getActiveTasks(): Promise<Task[]>;

  /**
   * Get failed tasks
   */
  getFailedTasks(): Promise<Task[]>;
}
