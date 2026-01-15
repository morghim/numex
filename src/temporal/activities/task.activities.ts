/**
 * Task Activities
 * Temporal activities for task operations
 */

import { taskService } from '../../services/task.service';

/**
 * Update task state
 */
export async function updateTaskStateActivity(
  workspacePath: string,
  taskId: string,
  newState: string
): Promise<any> {
  try {
    return await taskService.updateTaskState(workspacePath, taskId, newState);
  } catch (error: any) {
    throw new Error(`Failed to update task state: ${error.message}`);
  }
}

/**
 * Assign task to agent
 */
export async function assignTaskActivity(
  workspacePath: string,
  taskId: string,
  agentId: string
): Promise<any> {
  try {
    return await taskService.assignTask(workspacePath, taskId, agentId);
  } catch (error: any) {
    throw new Error(`Failed to assign task: ${error.message}`);
  }
}

/**
 * Get task
 */
export async function getTaskActivity(
  workspacePath: string,
  taskId: string
): Promise<any> {
  try {
    return await taskService.getTask(workspacePath, taskId);
  } catch (error: any) {
    throw new Error(`Failed to get task: ${error.message}`);
  }
}
