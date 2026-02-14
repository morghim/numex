/**
 * Task Scheduler Workflow
 * Pull-based scheduling: Polls for READY tasks and starts agent coordination workflows
 * جدولة المهام: يبحث عن المهام الجاهزة ويبدأ سير عمل تنسيق الوكيل
 */

import { proxyActivities, log, sleep, condition } from '@temporalio/workflow';
import type * as taskActivities from '../activities/task.activities.js';
import type * as schedulerActivities from '../activities/scheduler.activities.js';
import { agentCoordinationWorkflow } from './agent-coordination.workflow.js';

const {
  getReadyTasksActivity,
} = proxyActivities<typeof taskActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 3,
  },
});

const {
  startAgentCoordinationWorkflowActivity,
  getRunningWorkflowsActivity,
} = proxyActivities<typeof schedulerActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

export interface TaskSchedulerInput {
  workspacePath: string;
  pollIntervalSeconds?: number; // Default: 30 seconds
  maxConcurrentTasks?: number; // Default: 5
  enabled?: boolean; // Default: true
}

export interface TaskSchedulerOutput {
  success: boolean;
  tasksProcessed: number;
  error?: string;
}

/**
 * Task Scheduler Workflow
 * Continuously polls for READY tasks and schedules them
 */
export async function taskSchedulerWorkflow(
  input: TaskSchedulerInput
): Promise<TaskSchedulerOutput> {
  const pollInterval = (input.pollIntervalSeconds || 30) * 1000; // Convert to milliseconds
  const maxConcurrent = input.maxConcurrentTasks || 5;
  let tasksProcessed = 0;
  const runningWorkflows = new Set<string>();

  log.info('🚀 Starting Task Scheduler Workflow', {
    workspacePath: input.workspacePath,
    pollInterval: pollInterval / 1000 + 's',
    maxConcurrent,
  });

  try {
    while (input.enabled !== false) {
      log.info('🔍 Polling for READY tasks...', {
        workspacePath: input.workspacePath,
        runningCount: runningWorkflows.size,
      });

      // Get ready tasks
      const readyTasks = await getReadyTasksActivity(input.workspacePath);

      if (readyTasks.length === 0) {
        log.info('ℹ️  No ready tasks found, waiting...', {
          workspacePath: input.workspacePath,
        });
        await sleep(pollInterval);
        continue;
      }

      log.info(`📋 Found ${readyTasks.length} ready task(s)`, {
        workspacePath: input.workspacePath,
        taskIds: readyTasks.map((t) => t.id),
      });

      // Get currently running workflows to avoid duplicates
      const running = await getRunningWorkflowsActivity(input.workspacePath);
      running.forEach((wf) => runningWorkflows.add(wf));

      // Filter out tasks that already have running workflows
      const tasksToProcess = readyTasks.filter(
        (task) => !runningWorkflows.has(`task-${task.id}`)
      );

      // Limit concurrent tasks
      const availableSlots = maxConcurrent - runningWorkflows.size;
      const tasksToStart = tasksToProcess.slice(0, Math.max(0, availableSlots));

      if (tasksToStart.length === 0) {
        log.info('⏸️  Max concurrent tasks reached, waiting...', {
          workspacePath: input.workspacePath,
          running: runningWorkflows.size,
          maxConcurrent,
        });
        await sleep(pollInterval);
        continue;
      }

      // Start workflows for ready tasks
      for (const task of tasksToStart) {
        try {
          log.info('🚀 Starting agent coordination workflow', {
            taskId: task.id,
            taskTitle: task.title,
            workspacePath: input.workspacePath,
          });

          const workflowId = await startAgentCoordinationWorkflowActivity({
            workspacePath: input.workspacePath,
            taskId: task.id,
          });

          runningWorkflows.add(workflowId);
          tasksProcessed++;

          log.info('✅ Agent coordination workflow started', {
            taskId: task.id,
            workflowId,
            tasksProcessed,
          });
        } catch (error: any) {
          log.error('❌ Failed to start workflow for task', {
            taskId: task.id,
            error: error.message,
          });
        }
      }

      // Clean up completed workflows from tracking
      // (In production, you might want to use signals or queries to track workflow completion)
      if (runningWorkflows.size > 0) {
        const currentRunning = await getRunningWorkflowsActivity(input.workspacePath);
        const currentRunningSet = new Set(currentRunning);
        
        // Remove workflows that are no longer running
        for (const wfId of Array.from(runningWorkflows)) {
          if (!currentRunningSet.has(wfId)) {
            runningWorkflows.delete(wfId);
            log.info('🧹 Removed completed workflow from tracking', { workflowId: wfId });
          }
        }
      }

      // Wait before next poll
      await sleep(pollInterval);
    }

    log.info('✅ Task Scheduler Workflow completed', {
      workspacePath: input.workspacePath,
      tasksProcessed,
    });

    return {
      success: true,
      tasksProcessed,
    };
  } catch (error: any) {
    log.error('❌ Task Scheduler Workflow failed', {
      workspacePath: input.workspacePath,
      error: error.message,
    });

    return {
      success: false,
      tasksProcessed,
      error: error.message,
    };
  }
}

/**
 * Scheduled Task Scheduler Workflow
 * Runs on a schedule (e.g., every minute) to check for ready tasks
 */
export async function scheduledTaskSchedulerWorkflow(
  input: TaskSchedulerInput
): Promise<TaskSchedulerOutput> {
  log.info('⏰ Scheduled Task Scheduler run', {
    workspacePath: input.workspacePath,
  });

  // Get ready tasks
  const readyTasks = await getReadyTasksActivity(input.workspacePath);

  if (readyTasks.length === 0) {
    log.info('ℹ️  No ready tasks found');
    return {
      success: true,
      tasksProcessed: 0,
    };
  }

  // Get running workflows
  const running = await getRunningWorkflowsActivity(input.workspacePath);
  const runningSet = new Set(running);

  // Filter tasks without running workflows
  const tasksToProcess = readyTasks.filter(
    (task) => !runningSet.has(`task-${task.id}`)
  );

  const maxConcurrent = input.maxConcurrentTasks || 5;
  const availableSlots = maxConcurrent - running.length;
  const tasksToStart = tasksToProcess.slice(0, Math.max(0, availableSlots));

  let tasksProcessed = 0;

  // Start workflows
  for (const task of tasksToStart) {
    try {
      log.info('🚀 Starting agent coordination workflow', {
        taskId: task.id,
        taskTitle: task.title,
      });

      const workflowId = await startAgentCoordinationWorkflowActivity({
        workspacePath: input.workspacePath,
        taskId: task.id,
      });

      tasksProcessed++;
      log.info('✅ Workflow started', { taskId: task.id, workflowId });
    } catch (error: any) {
      log.error('❌ Failed to start workflow', {
        taskId: task.id,
        error: error.message,
      });
    }
  }

  return {
    success: true,
    tasksProcessed,
  };
}
