/**
 * Task Activities
 * Temporal activities for task operations
 */

import { taskService } from '../../services/task.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Update task state
 */
export async function updateTaskStateActivity(
  workspacePath: string,
  taskId: string,
  newState: string
): Promise<any> {
  console.log(`🔄 [Activity] Updating task state`);
  console.log(`   Task ID: ${taskId}`);
  console.log(`   New state: ${newState}`);
  console.log(`   Status: UPDATING_STATE`);
  
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const result = await taskService.updateTaskState(actualWorkspacePath, taskId, newState);
    console.log(`✅ [Activity] Task state updated successfully`);
    console.log(`   Task ID: ${taskId}`);
    console.log(`   State: ${newState}`);
    console.log(`   Status: STATE_UPDATED`);
    return result;
  } catch (error: any) {
    console.error(`❌ [Activity] Failed to update task state`);
    console.error(`   Task ID: ${taskId}`);
    console.error(`   New state: ${newState}`);
    console.error(`   Error: ${error.message}`);
    console.error(`   Status: STATE_UPDATE_FAILED`);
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
  console.log(`📌 [Activity] Assigning task to agent`);
  console.log(`   Task ID: ${taskId}`);
  console.log(`   Agent ID: ${agentId}`);
  console.log(`   Status: ASSIGNING_TASK`);
  
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const result = await taskService.assignTask(actualWorkspacePath, taskId, agentId);
    console.log(`✅ [Activity] Task assigned successfully`);
    console.log(`   Task ID: ${taskId}`);
    console.log(`   Agent ID: ${agentId}`);
    console.log(`   Status: TASK_ASSIGNED`);
    return result;
  } catch (error: any) {
    console.error(`❌ [Activity] Failed to assign task`);
    console.error(`   Task ID: ${taskId}`);
    console.error(`   Agent ID: ${agentId}`);
    console.error(`   Error: ${error.message}`);
    console.error(`   Status: ASSIGNMENT_FAILED`);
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
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await taskService.getTask(actualWorkspacePath, taskId);
  } catch (error: any) {
    throw new Error(`Failed to get task: ${error.message}`);
  }
}

/**
 * Get ready tasks (for pull-based scheduling)
 */
export async function getReadyTasksActivity(
  workspacePath: string
): Promise<any[]> {
  console.log('📋 [Activity] Getting ready tasks');
  console.log(`   Workspace: ${workspacePath}`);
  
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const tasks = await taskService.getTasksByProject(actualWorkspacePath, 'READY');
    
    // Filter out tasks that are already assigned to agents (in progress)
    const readyTasks = tasks.filter(
      (task) => !task.assignedAgent && task.state === 'READY'
    );
    
    console.log(`✅ [Activity] Found ${readyTasks.length} ready task(s)`);
    console.log(`   Task IDs: ${readyTasks.map((t) => t.id).join(', ')}`);
    
    return readyTasks;
  } catch (error: any) {
    console.error('❌ [Activity] Failed to get ready tasks');
    console.error(`   Error: ${error.message}`);
    throw new Error(`Failed to get ready tasks: ${error.message}`);
  }
}
