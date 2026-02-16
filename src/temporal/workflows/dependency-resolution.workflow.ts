/**
 * Dependency Resolution Workflow
 * Resolves task dependencies and unblocks tasks
 */

import { proxyActivities, log, condition } from '@temporalio/workflow';
import type * as taskActivities from '../activities/task.activities.js';
import { workflowOptions } from './workflow-options.js';

const {
  getTaskActivity,
  updateTaskStateActivity,
} = proxyActivities<typeof taskActivities>({
  ...workflowOptions.short1m,
});

export interface DependencyResolutionInput {
  workspacePath: string;
  taskId: string;
}

/**
 * Dependency resolution workflow
 * Checks if task dependencies are resolved and unblocks task if ready
 */
export async function dependencyResolutionWorkflow(
  input: DependencyResolutionInput
): Promise<{
  resolved: boolean;
  unblocked: boolean;
  remainingDependencies: string[];
}> {
  log.info('Starting dependency resolution workflow', { taskId: input.taskId });

  try {
    // Get task
    const taskRaw = await getTaskActivity(input.workspacePath, input.taskId);
    if (!taskRaw) {
      return {
        resolved: false,
        unblocked: false,
        remainingDependencies: [],
      };
    }
    const task = taskRaw as { dependencies?: string[]; state?: string };

    // If no dependencies, task is already resolved
    if (!task.dependencies || task.dependencies.length === 0) {
      return {
        resolved: true,
        unblocked: false,
        remainingDependencies: [],
      };
    }

    // Check each dependency
    const remainingDependencies: string[] = [];
    for (const depId of task.dependencies) {
      const depTaskRaw = await getTaskActivity(input.workspacePath, depId);
      
      if (!depTaskRaw) {
        remainingDependencies.push(depId);
        continue;
      }
      const depTask = depTaskRaw as { state?: string };

      // Dependency is resolved if it's in 'done' state
      if (depTask.state !== 'done') {
        remainingDependencies.push(depId);
      }
    }

    const resolved = remainingDependencies.length === 0;

    // If all dependencies resolved and task is blocked, unblock it
    if (resolved && task.state === 'blocked') {
      await updateTaskStateActivity(input.workspacePath, input.taskId, 'ready');
      log.info('Task unblocked', { taskId: input.taskId });
      
      return {
        resolved: true,
        unblocked: true,
        remainingDependencies: [],
      };
    }

    return {
      resolved,
      unblocked: false,
      remainingDependencies,
    };
  } catch (error: any) {
    log.error('Dependency resolution failed', { error: error.message, taskId: input.taskId });
    return {
      resolved: false,
      unblocked: false,
      remainingDependencies: [],
    };
  }
}
