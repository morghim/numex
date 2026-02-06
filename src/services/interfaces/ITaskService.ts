/**
 * Task Service Interface
 * Contract for task management operations.
 */

/** Minimal task representation returned by the service */
export interface TaskRecord {
  id: string;
  githubIssueNumber?: number;
  title?: string;
  state?: string;
  [key: string]: unknown;
}

/** Context metadata for task creation */
export interface TaskCreateContext {
  workflowName?: string;
  activityName?: string;
  source?: string;
  workspaceSource?: string;
  additionalInfo?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ITaskService {
  /** Get tasks for a project by workspace path */
  getTasksByProject(workspacePath: string): Promise<TaskRecord[]>;

  /** Create a new task */
  createTask(workspacePath: string, data: Record<string, unknown>, context?: TaskCreateContext): Promise<TaskRecord>;

  /** Update a task */
  updateTask(workspacePath: string, taskId: string, updates: Record<string, unknown>): Promise<TaskRecord>;
}
