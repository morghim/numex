/**
 * Task Lifecycle Workflow
 * Manages task state transitions and validation
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as activities from '../activities/validation.activities.js';
import type * as taskActivities from '../activities/task.activities.js';

const { validateTaskActivity, validateStateTransitionActivity } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 3,
  },
});

const { updateTaskStateActivity } = proxyActivities<typeof taskActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 3,
  },
});

export interface TaskStateTransitionInput {
  workspacePath: string;
  taskId: string;
  currentState: string;
  newState: string;
  reason?: string;
}

/**
 * Task lifecycle workflow
 * Handles state transitions with validation
 */
export async function taskLifecycleWorkflow(
  input: TaskStateTransitionInput
): Promise<{
  success: boolean;
  newState: string;
  error?: string;
}> {
  log.info('Starting task lifecycle workflow', { taskId: input.taskId, currentState: input.currentState, newState: input.newState });

  try {
    // Validate task structure
    const taskValidation = await validateTaskActivity({
      id: input.taskId,
      title: 'dummy', // Will be validated in activity
      state: input.currentState,
    });

    if (!taskValidation.valid) {
      return {
        success: false,
        newState: input.currentState,
        error: `Task validation failed: ${taskValidation.errors.join(', ')}`,
      };
    }

    // Validate state transition
    const transitionValidation = await validateStateTransitionActivity(
      input.currentState,
      input.newState
    );

    if (!transitionValidation.valid) {
      return {
        success: false,
        newState: input.currentState,
        error: transitionValidation.reason || 'Invalid state transition',
      };
    }

    // Update task state
    await updateTaskStateActivity(input.workspacePath, input.taskId, input.newState);

    log.info('Task state updated successfully', { taskId: input.taskId, newState: input.newState });

    return {
      success: true,
      newState: input.newState,
    };
  } catch (error: any) {
    log.error('Task lifecycle workflow failed', { error: error.message, taskId: input.taskId });
    return {
      success: false,
      newState: input.currentState,
      error: error.message,
    };
  }
}
