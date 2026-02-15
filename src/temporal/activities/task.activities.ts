/**
 * Task Activities
 * Temporal activities for task operations
 */

import { taskService, TaskServiceCallerContext } from '../../services/task.service.js';
import type { CreateTaskInput } from '../../database/repositories/task.repository.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';
import { logger } from '../../utils/logger.js';

/**
 * Update task state
 */
export async function updateTaskStateActivity(
  workspacePath: string,
  taskId: string,
  newState: string,
  workflowName?: string // Optional workflow name for tracking
): Promise<unknown> {
  logger.info('🔄 [Activity] Updating task state', {
    taskId,
    newState,
    workspacePath,
    workflowName: workflowName || 'unknown',
    status: 'UPDATING_STATE',
  });
  
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    
    const result = workflowName
      ? await taskService.updateTaskState(
          actualWorkspacePath,
          taskId,
          newState,
          {
            workflowName,
            activityName: 'updateTaskStateActivity',
            source: 'temporal-activity',
            workspaceSource: 'input.workspacePath',
            additionalInfo: {
              taskId,
              newState,
              mappedPath: actualWorkspacePath,
              workflowName,
            },
          } satisfies TaskServiceCallerContext
        )
      : await taskService.updateTaskState(actualWorkspacePath, taskId, newState);
    logger.info(`✅ [Activity] Task state updated successfully`);
    logger.info(`   Task ID: ${taskId}`);
    logger.info(`   State: ${newState}`);
    logger.info(`   Status: STATE_UPDATED`);
    return result;
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to update task state`);
    logger.error(`   Task ID: ${taskId}`);
    logger.error(`   New state: ${newState}`);
    logger.error(`   Error: ${(error as Error).message}`);
    logger.error(`   Status: STATE_UPDATE_FAILED`);
    throw new Error(`Failed to update task state: ${(error as Error).message}`);
  }
}

/**
 * Assign task to agent
 */
export async function assignTaskActivity(
  workspacePath: string,
  taskId: string,
  agentId: string,
  workflowName?: string // Optional workflow name for tracking
): Promise<unknown> {
  logger.info('📌 [Activity] Assigning task to agent', {
    taskId,
    agentId,
    workspacePath,
    workflowName: workflowName || 'unknown',
    status: 'ASSIGNING_TASK',
  });
  
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    
    const result = workflowName
      ? await taskService.assignTask(
          actualWorkspacePath,
          taskId,
          agentId,
          {
            workflowName,
            activityName: 'assignTaskActivity',
            source: 'temporal-activity',
            workspaceSource: 'input.workspacePath',
            additionalInfo: {
              taskId,
              agentId,
              mappedPath: actualWorkspacePath,
              workflowName,
            },
          } satisfies TaskServiceCallerContext
        )
      : await taskService.assignTask(actualWorkspacePath, taskId, agentId);
    logger.info(`✅ [Activity] Task assigned successfully`);
    logger.info(`   Task ID: ${taskId}`);
    logger.info(`   Agent ID: ${agentId}`);
    logger.info(`   Status: TASK_ASSIGNED`);
    return result;
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to assign task`);
    logger.error(`   Task ID: ${taskId}`);
    logger.error(`   Agent ID: ${agentId}`);
    logger.error(`   Error: ${(error as Error).message}`);
    logger.error(`   Status: ASSIGNMENT_FAILED`);
    throw new Error(`Failed to assign task: ${(error as Error).message}`);
  }
}

/**
 * Get task
 */
export async function getTaskActivity(
  workspacePath: string,
  taskId: string,
  workflowName?: string // Optional workflow name for tracking
): Promise<unknown> {
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    
    return workflowName
      ? await taskService.getTask(
          actualWorkspacePath,
          taskId,
          {
            workflowName,
            activityName: 'getTaskActivity',
            source: 'temporal-activity',
            workspaceSource: 'input.workspacePath',
            additionalInfo: {
              taskId,
              mappedPath: actualWorkspacePath,
              workflowName,
            },
          } satisfies TaskServiceCallerContext
        )
      : await taskService.getTask(actualWorkspacePath, taskId);
  } catch (error: unknown) {
    throw new Error(`Failed to get task: ${(error as Error).message}`);
  }
}

/**
 * Create task
 */
export async function createTaskActivity(
  workspacePath: string,
  input: Record<string, unknown>,
  workflowName?: string // Optional workflow name for tracking
): Promise<unknown> {
  // Capture call stack for debugging
  const stackTrace = new Error().stack;
  const stackLines = stackTrace?.split('\n') || [];
  
  // Extract caller information from stack trace
  const directCaller = stackLines.length > 2 ? stackLines[2]?.trim() || 'unknown' : 'unknown';
  const indirectCaller = stackLines.length > 3 ? stackLines[3]?.trim() || 'unknown' : 'unknown';
  const workflowCaller = stackLines.length > 4 ? stackLines[4]?.trim() || 'unknown' : 'unknown';
  
  // Parse file and line information
  const parseCaller = (line: string) => {
    const match = line.match(/at\s+(.+?):(\d+):(\d+)/);
    if (match) {
      const fullPath = match[1];
      const fileName = fullPath.split('/').pop() || fullPath.split('\\').pop() || fullPath;
      return {
        file: fileName,
        fullPath,
        line: match[2],
        column: match[3],
        fullLine: line,
      };
    }
    // Try to match function name
    const funcMatch = line.match(/at\s+(\w+)/);
    return {
      file: 'unknown',
      fullPath: 'unknown',
      line: 'unknown',
      column: 'unknown',
      function: funcMatch?.[1] || 'unknown',
      fullLine: line,
    };
  };
  
  const directCallerInfo = parseCaller(directCaller);
  const indirectCallerInfo = parseCaller(indirectCaller);
  const workflowCallerInfo = parseCaller(workflowCaller);
  
  // Determine if called from workflow or directly
  const isFromWorkflow = directCallerInfo.fullPath.includes('workflow') || 
                         indirectCallerInfo.fullPath.includes('workflow') ||
                         workflowCallerInfo.fullPath.includes('workflow');
  
  logger.info('📝 [Activity] createTaskActivity called', {
    title: input.title,
    workspacePath,
    workspacePathType: typeof workspacePath,
    workspacePathLength: workspacePath?.length || 0,
    projectId: input.projectId || 'NOT PROVIDED',
    githubIssueNumber: input.githubIssueNumber || 'none',
    state: input.state || 'not set',
    priority: input.priority || 'not set',
    workflowName: workflowName || 'NOT_PROVIDED',
    workflowNameProvided: !!workflowName,
    isFromWorkflow,
    callerInfo: {
      direct: {
        file: directCallerInfo.file,
        fullPath: directCallerInfo.fullPath,
        line: directCallerInfo.line,
        function: directCallerInfo.function,
      },
      indirect: {
        file: indirectCallerInfo.file,
        fullPath: indirectCallerInfo.fullPath,
        line: indirectCallerInfo.line,
        function: indirectCallerInfo.function,
      },
      workflow: {
        file: workflowCallerInfo.file,
        fullPath: workflowCallerInfo.fullPath,
        line: workflowCallerInfo.line,
        function: workflowCallerInfo.function,
      },
      stackTrace: stackLines.slice(0, 10).join('\n'), // First 10 lines of stack
    },
    status: 'CREATING_TASK',
    timestamp: new Date().toISOString(),
  });
  
  logger.info('═══════════════════════════════════════════════════════════════');
  logger.info('📝 [Activity] createTaskActivity CALLED FROM:');
  logger.info('═══════════════════════════════════════════════════════════════');
  logger.info(`   Workflow Name: ${workflowName || 'NOT_PROVIDED'} ${!workflowName ? '⚠️  MISSING!' : '✅'}`);
  logger.info(`   Called from Workflow: ${isFromWorkflow ? 'YES ✅' : 'NO ❌'}`);
  logger.info(`   Direct Caller: ${directCallerInfo.file}:${directCallerInfo.line}`);
  logger.info(`   Direct Caller Path: ${directCallerInfo.fullPath}`);
  logger.info(`   Indirect Caller: ${indirectCallerInfo.file}:${indirectCallerInfo.line}`);
  logger.info(`   Workflow Caller: ${workflowCallerInfo.file}:${workflowCallerInfo.line}`);
  logger.info(`   Workspace Path: ${workspacePath}`);
  logger.info(`   Project ID: ${input.projectId || 'NOT PROVIDED'}`);
  logger.info(`   GitHub Issue: ${input.githubIssueNumber || 'none'}`);
  logger.info(`   Task Title: ${input.title || 'NOT PROVIDED'}`);
  logger.info('═══════════════════════════════════════════════════════════════');
  
  // Validate projectId
  if (!input.projectId) {
    logger.error('❌ [Activity] Project ID is missing', {
      title: input.title,
      status: 'TASK_CREATION_FAILED - MISSING_PROJECT_ID',
    });
    throw new Error('Project ID is required to create a task');
  }
  
  logger.info('✅ [Activity] Project ID validated', {
    projectId: input.projectId,
  });
  
  try {
    // Use workspace path directly (should be mapped before reaching activity)
    // Detailed logging before calling taskService
    logger.info('📋 [Activity] About to call taskService.createTask', {
      workspacePath,
      workspacePathType: typeof workspacePath,
      workspacePathLength: workspacePath?.length || 0,
      workspacePathResolved: workspacePath,
      isWorkspacePathEmpty: !workspacePath || workspacePath.trim() === '',
      inputDetails: {
        projectId: input.projectId,
        title: input.title || 'NOT PROVIDED',
        description: input.description ? `${String(input.description).substring(0, 100)}...` : 'NOT PROVIDED',
        githubIssueNumber: input.githubIssueNumber || 'NOT PROVIDED',
        state: input.state || 'NOT PROVIDED',
        priority: input.priority || 'NOT PROVIDED',
        hasFilesToModify: Array.isArray(input.filesToModify) ? input.filesToModify.length : 0,
        hasFilesToRead: Array.isArray(input.filesToRead) ? input.filesToRead.length : 0,
        hasDependencies: Array.isArray(input.dependencies) ? input.dependencies.length : 0,
        hasBlockers: Array.isArray(input.blockers) ? input.blockers.length : 0,
      },
      timestamp: new Date().toISOString(),
      status: 'BEFORE_TASK_SERVICE_CALL',
    });
    
    logger.debug('🔍 [Activity] Full input object before taskService', {
      fullInput: JSON.stringify(input, null, 2),
      workspacePath,
    });
    
    // Create caller context for tracking
    const callerContext: TaskServiceCallerContext = {
      workflowName: workflowName || 'unknown-workflow', // From workflow parameter or default
      activityName: 'createTaskActivity',
      source: 'temporal-activity',
      workspaceSource: 'input.workspacePath', // From workflow input
      additionalInfo: {
        taskId: input.projectId ? `project-${input.projectId}` : 'unknown',
        githubIssueNumber: input.githubIssueNumber || null,
        workflowName: workflowName || 'unknown',
        directCaller: `${directCallerInfo.file}:${directCallerInfo.line}`,
        directCallerPath: directCallerInfo.fullPath,
        indirectCaller: `${indirectCallerInfo.file}:${indirectCallerInfo.line}`,
        workflowCaller: `${workflowCallerInfo.file}:${workflowCallerInfo.line}`,
        isFromWorkflow,
        timestamp: new Date().toISOString(),
      },
    };
    
    logger.info('🔍 [Activity] Caller context created', {
      workflowName: callerContext.workflowName,
      activityName: callerContext.activityName,
      source: callerContext.source,
      workspaceSource: callerContext.workspaceSource,
      additionalInfo: callerContext.additionalInfo,
    });
    
    logger.info('📋 [Activity] Full caller context details:', {
      workflowName: callerContext.workflowName,
      activityName: callerContext.activityName,
      source: callerContext.source,
      workspaceSource: callerContext.workspaceSource,
      isFromWorkflow,
      directCaller: `${directCallerInfo.file}:${directCallerInfo.line}`,
      indirectCaller: `${indirectCallerInfo.file}:${indirectCallerInfo.line}`,
      workflowCaller: `${workflowCallerInfo.file}:${workflowCallerInfo.line}`,
      additionalInfo: callerContext.additionalInfo,
    });
    
    const task = await taskService.createTask(workspacePath, input as unknown as CreateTaskInput, callerContext);
    
    logger.info('✅ [Activity] Task created successfully', {
      taskId: task.id,
      title: task.title,
      projectId: task.projectId,
      state: task.state,
      workflowName: workflowName || 'NOT_PROVIDED',
      directCaller: `${directCallerInfo.file}:${directCallerInfo.line}`,
      directCallerPath: directCallerInfo.fullPath,
      indirectCaller: `${indirectCallerInfo.file}:${indirectCallerInfo.line}`,
      workflowCaller: `${workflowCallerInfo.file}:${workflowCallerInfo.line}`,
      isFromWorkflow,
      status: 'TASK_CREATED',
    });
    
    logger.info('═══════════════════════════════════════════════════════════════');
    logger.info('✅ [Activity] Task created successfully');
    logger.info('═══════════════════════════════════════════════════════════════');
    logger.info(`   Task ID: ${task.id}`);
    logger.info(`   Title: ${task.title}`);
    logger.info(`   Project ID: ${task.projectId}`);
    logger.info(`   State: ${task.state}`);
    logger.info(`   Workflow Name: ${workflowName || 'NOT_PROVIDED'} ${!workflowName ? '⚠️  MISSING!' : '✅'}`);
    logger.info(`   Called From: ${directCallerInfo.file}:${directCallerInfo.line}`);
    logger.info(`   Full Path: ${directCallerInfo.fullPath}`);
    logger.info('═══════════════════════════════════════════════════════════════');
    
    return task;
  } catch (error: unknown) {
    const err = error as Error;
    logger.error('❌ [Activity] Failed to create task', {
      title: (input as Record<string, unknown>).title,
      projectId: (input as Record<string, unknown>).projectId || 'NOT PROVIDED',
      workspacePath,
      workspacePathType: typeof workspacePath,
      workspacePathLength: workspacePath?.length || 0,
      workflowName: workflowName || 'NOT_PROVIDED',
      workflowNameProvided: !!workflowName,
      directCaller: `${directCallerInfo.file}:${directCallerInfo.line}`,
      directCallerPath: directCallerInfo.fullPath,
      indirectCaller: `${indirectCallerInfo.file}:${indirectCallerInfo.line}`,
      workflowCaller: `${workflowCallerInfo.file}:${workflowCallerInfo.line}`,
      isFromWorkflow,
      error: err.message,
      errorStack: err.stack || 'no stack trace',
      status: 'TASK_CREATION_FAILED',
    });
    
    logger.error('═══════════════════════════════════════════════════════════════');
    logger.error('❌ [Activity] Failed to create task');
    logger.error('═══════════════════════════════════════════════════════════════');
    logger.error(`   Title: ${input.title || 'NOT PROVIDED'}`);
    logger.error(`   Project ID: ${input.projectId || 'NOT PROVIDED'}`);
    logger.error(`   Workflow Name: ${workflowName || 'NOT_PROVIDED'} ${!workflowName ? '⚠️  MISSING!' : '✅'}`);
    logger.error(`   Called From: ${directCallerInfo.file}:${directCallerInfo.line}`);
    logger.error(`   Full Path: ${directCallerInfo.fullPath}`);
    logger.error(`   Error: ${err.message}`);
    logger.error(`   Stack: ${err.stack || 'no stack trace'}`);
    logger.error('═══════════════════════════════════════════════════════════════');
    
    throw new Error(`Failed to create task: ${err.message}`);
  }
}

/**
 * Get ready tasks (for pull-based scheduling)
 */
export async function getReadyTasksActivity(
  workspacePath: string
): Promise<unknown[]> {
  logger.info('📋 [Activity] Getting ready tasks');
  logger.info(`   Workspace: ${workspacePath}`);
  
  try {
    // Map workspace path for Docker container
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const tasks = await taskService.getTasksByProject(actualWorkspacePath, 'READY');
    
    // Filter out tasks that are already assigned to agents (in progress)
    const readyTasks = tasks.filter(
      (task) => !task.assignedAgent && task.state === 'READY'
    );
    
    logger.info(`✅ [Activity] Found ${readyTasks.length} ready task(s)`);
    logger.info(`   Task IDs: ${readyTasks.map((t) => t.id).join(', ')}`);
    
    return readyTasks;
  } catch (error: unknown) {
    logger.error('❌ [Activity] Failed to get ready tasks');
    logger.error(`   Error: ${(error as Error).message}`);
    throw new Error(`Failed to get ready tasks: ${(error as Error).message}`);
  }
}
