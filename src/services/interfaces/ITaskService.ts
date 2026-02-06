/**
 * Task Service Interface
 * Contract for task management operations.
 */

export interface ITaskService {
  /** Get tasks for a project by workspace path */
  getTasksByProject(workspacePath: string): Promise<any[]>;

  /** Create a new task */
  createTask(workspacePath: string, data: any, context?: any): Promise<any>;

  /** Update a task */
  updateTask(workspacePath: string, taskId: string, updates: any): Promise<any>;
}
