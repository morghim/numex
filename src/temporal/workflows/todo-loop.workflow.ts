/**
 * Todo Loop Workflow
 * Monitors and processes todos sequentially until all are completed
 */

import { proxyActivities, log, sleep } from '@temporalio/workflow';
import type * as todoActivities from '../activities/todo.activities.js';
import type * as agentActivities from '../activities/agent.activities.js';
import type * as taskActivities from '../activities/task.activities.js';
import type * as todoVerificationActivities from '../activities/todo-verification.activities.js';
import type * as mcpTodoSyncActivities from '../activities/mcp-todo-sync.activities.js';
import type * as todoAdvancedActivities from '../activities/todo-advanced.activities.js';
import type * as agentWorkspaceActivities from '../activities/agent-workspace.activities.js';
import type * as githubActivities from '../activities/github.activities.js';

const {
  getPendingTodosActivity,
  getReadyTodosActivity,
  updateTodoStatusActivity,
  checkTodosCompletionActivity,
  checkTodoDependenciesActivity,
  getTodosByTaskActivity,
} = proxyActivities<typeof todoActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  verifyTodoCompletionActivity,
} = proxyActivities<typeof todoVerificationActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  checkMCPUpdatesActivity,
} = proxyActivities<typeof mcpTodoSyncActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  groupIndependentTodosActivity,
  createTodoDynamicallyActivity,
} = proxyActivities<typeof todoAdvancedActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  getAgentResponseActivity,
} = proxyActivities<typeof agentActivities>({
  startToCloseTimeout: '30 minutes',
  retry: {
    maximumAttempts: 1,
  },
});

const {
  getTaskActivity,
  updateTaskStateActivity,
} = proxyActivities<typeof taskActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  getAgentWorkspaceActivity,
  createAgentWorkspaceActivity,
} = proxyActivities<typeof agentWorkspaceActivities>({
  startToCloseTimeout: '5 minutes',
});

const {
  commitAndPushTodoChangesActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '5 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

export interface TodoLoopWorkflowInput {
  workspacePath: string;
  taskId: string;
  /** When provided (e.g. from parent workflow), use this agent workspace instead of resolving/creating one */
  agentWorkspacePath?: string;
  /** Parent's session ID for the issue; all todo runs reuse this Cursor session instead of creating new ones */
  resumeSessionId?: string;
  maxIterations?: number; // Default: 50
  checkIntervalMs?: number; // Default: 5000 (5 seconds)
  enableParallelProcessing?: boolean; // Default: false
  maxParallelTodos?: number; // Default: 3
  enableRetry?: boolean; // Default: true
  maxRetries?: number; // Default: 3
  retryDelayMs?: number; // Default: 5000
}

export interface TodoLoopWorkflowOutput {
  success: boolean;
  completedTodos: number;
  totalTodos: number;
  iterations: number;
  parallelProcessed?: number;
  retriedTodos?: number;
  error?: string;
}

/**
 * Todo Loop Workflow
 * Processes todos sequentially until all are completed or max iterations reached
 */
export async function todoLoopWorkflow(
  input: TodoLoopWorkflowInput
): Promise<TodoLoopWorkflowOutput> {
  const maxIterations = input.maxIterations || 50;
  const checkIntervalMs = input.checkIntervalMs || 5000;
  const enableParallel = input.enableParallelProcessing || false;
  const maxParallel = input.maxParallelTodos || 3;
  const enableRetry = input.enableRetry !== false; // Default: true
  const maxRetries = input.maxRetries || 3;
  const retryDelayMs = input.retryDelayMs || 5000;
  
  let iterations = 0;
  let completedTodos = 0;
  let totalTodos = 0;
  let parallelProcessed = 0;
  let retriedTodos = 0;
  let lastMCPCheckTime = new Date();
  
  // Track retry attempts per todo
  const todoRetryCount = new Map<string, number>();

  log.info('🔄 Starting Todo Loop Workflow', {
    workspacePath: input.workspacePath,
    taskId: input.taskId,
    maxIterations,
    checkIntervalMs,
  });

  // Resolve agent workspace: use passed-in path from parent, or get/create from task
  let agentWorkspacePath: string | null = null;
  let taskGithubIssueNumber: number | undefined = undefined;

  if (input.agentWorkspacePath) {
    agentWorkspacePath = input.agentWorkspacePath;
    log.info('✅ Using agent workspace passed from parent', {
      taskId: input.taskId,
      agentWorkspacePath,
    });
  }

  try {
    const task = await getTaskActivity(input.workspacePath, input.taskId, 'todoLoopWorkflow');
    if (task) {
      taskGithubIssueNumber = task.githubIssueNumber || undefined;
    }

    if (!agentWorkspacePath) {
      const agentId: string | null = task?.assignedAgent ?? null;
      const agentType: string = task?.agent?.type || 'unknown';
      if (agentId) {
        log.info('🔍 Getting agent workspace for todo loop', {
          taskId: input.taskId,
          agentId,
          agentType,
          projectWorkspacePath: input.workspacePath,
          githubIssueNumber: taskGithubIssueNumber,
        });
        agentWorkspacePath = await getAgentWorkspaceActivity(
          input.workspacePath,
          agentId,
          input.taskId
        );
        if (!agentWorkspacePath) {
          log.info('📦 Creating agent workspace for todo loop', {
            taskId: input.taskId,
            agentId,
            agentType,
          });
          agentWorkspacePath = await createAgentWorkspaceActivity(
            input.workspacePath,
            agentId,
            agentType,
            input.taskId,
            task?.sessionId || undefined
          );
          log.info('✅ Agent workspace created for todo loop', {
            agentWorkspacePath,
            taskId: input.taskId,
          });
        } else {
          log.info('✅ Using existing agent workspace for todo loop', {
            agentWorkspacePath,
            taskId: input.taskId,
          });
        }
      } else {
        log.warn('⚠️ Task not assigned to agent, using project workspace for agent execution', {
          taskId: input.taskId,
          hasAssignedAgent: !!task?.assignedAgent,
        });
        agentWorkspacePath = input.workspacePath;
      }
    }
  } catch (error: any) {
    log.warn('⚠️ Failed to get agent workspace, falling back to project workspace', {
      taskId: input.taskId,
      error: error.message,
    });
    if (!agentWorkspacePath) {
      agentWorkspacePath = input.workspacePath;
    }
  }

  try {
    // Early exit: Check if there are any todos at all
    // Use project workspace for database operations
    const allTodosInitial = await getTodosByTaskActivity(input.workspacePath, input.taskId);
    if (allTodosInitial.length === 0) {
      log.info('✅ No todos found for task, exiting immediately', {
        taskId: input.taskId,
      });
      return {
        success: true,
        completedTodos: 0,
        totalTodos: 0,
        iterations: 0,
        parallelProcessed: enableParallel ? 0 : undefined,
        retriedTodos: enableRetry ? 0 : undefined,
      };
    }
    
    totalTodos = allTodosInitial.length;
    log.info(`📋 Found ${totalTodos} total todos for task`, {
      taskId: input.taskId,
      totalTodos,
    });

    while (iterations < maxIterations) {
      iterations++;

      log.info(`🔍 Iteration ${iterations}: Checking for pending todos`, {
        taskId: input.taskId,
        iteration: iterations,
      });

      // Check for MCP updates (todos that agents may have updated via MCP)
      try {
        const mcpUpdates = await checkMCPUpdatesActivity(
          input.workspacePath,
          input.taskId,
          lastMCPCheckTime.toISOString()
        );
        if (mcpUpdates.length > 0) {
          log.info(`🔄 Found ${mcpUpdates.length} MCP updates`, {
            taskId: input.taskId,
            updates: mcpUpdates.map((u) => ({ id: u.id, title: u.title, status: u.status })),
          });
        }
        lastMCPCheckTime = new Date();
      } catch (error: any) {
        log.warn('⚠️  Failed to check MCP updates, continuing', {
          taskId: input.taskId,
          error: error.message,
        });
      }

      // Get ready todos (pending with all dependencies completed)
      // This ensures we only process todos that can actually be worked on
      const readyTodos = await getReadyTodosActivity(
        input.workspacePath,
        input.taskId
      );

      // Also get all pending todos for counting
      const pendingTodos = await getPendingTodosActivity(
        input.workspacePath,
        input.taskId
      );

      // Update total todos count dynamically (in case new todos are created)
      const allTodos = await getTodosByTaskActivity(input.workspacePath, input.taskId);
      totalTodos = allTodos.length;
      
      if (iterations === 1) {
        log.info(`📋 Found ${totalTodos} total todos (${pendingTodos.length} pending)`, {
          taskId: input.taskId,
          totalTodos,
          pendingCount: pendingTodos.length,
        });
      } else {
        // For subsequent iterations, log current status
        log.info(`📊 Current todo status`, {
          taskId: input.taskId,
          pendingCount: pendingTodos.length,
          completedCount: completedTodos,
          totalTodos,
        });
      }

      // If no pending todos, check if all are completed
      if (pendingTodos.length === 0) {
        log.info('✅ No pending todos, checking completion status', {
          taskId: input.taskId,
        });

        const allCompleted = await checkTodosCompletionActivity(
          input.workspacePath,
          input.taskId
        );

        if (allCompleted) {
          log.info('🎉 All todos completed!', {
            taskId: input.taskId,
            iterations,
            completedTodos,
            totalTodos,
          });

          // Update task state to TESTING
          // Use project workspace for database operations
          await updateTaskStateActivity(input.workspacePath, input.taskId, 'testing', 'todoLoopWorkflow');
          log.info('✅ Task state updated to TESTING', { taskId: input.taskId });

          return {
            success: true,
            completedTodos,
            totalTodos,
            iterations,
            parallelProcessed: enableParallel ? parallelProcessed : undefined,
            retriedTodos: enableRetry ? retriedTodos : undefined,
          };
        } else {
          // Wait before checking again
          log.info('⏳ Waiting before next check', {
            taskId: input.taskId,
            checkIntervalMs,
          });
          await sleep(checkIntervalMs);
          continue;
        }
      }

      // Group todos for parallel processing if enabled
      let todosToProcess: Array<{ id: string; title: string; priority: string; status: string }>[];
      
      if (enableParallel && readyTodos.length > 1) {
        log.info('🔄 Grouping todos for parallel processing', {
          taskId: input.taskId,
          totalReady: readyTodos.length,
        });
        
        try {
          const groups = await groupIndependentTodosActivity(
            input.workspacePath,
            input.taskId
          );
          
          // Flatten groups but respect maxParallel limit
          todosToProcess = [];
          for (const group of groups) {
            if (group.canProcessInParallel && group.todos.length > 1) {
              // Split into chunks of maxParallel
              for (let i = 0; i < group.todos.length; i += maxParallel) {
                todosToProcess.push(group.todos.slice(i, i + maxParallel).map(todo => ({ ...todo, status: 'pending' })));
              }
            } else {
              // Single todos or non-parallel groups
              for (const todo of group.todos) {
                todosToProcess.push([{ ...todo, status: 'pending' }]);
              }
            }
          }
          
          log.info(`✅ Grouped into ${todosToProcess.length} processing batches`, {
            taskId: input.taskId,
            parallelBatches: todosToProcess.filter((batch) => batch.length > 1).length,
          });
        } catch (error: any) {
          log.warn('⚠️  Failed to group todos, falling back to sequential', {
            taskId: input.taskId,
            error: error.message,
          });
          // Fallback to sequential
          todosToProcess = readyTodos.map((todo) => [todo]);
        }
      } else {
        // Sequential processing
        todosToProcess = readyTodos.map((todo) => [todo]);
      }

      // Process todos (in parallel batches if enabled, otherwise sequentially)
      for (const todoBatch of todosToProcess) {
        // Process batch (parallel if multiple, sequential if single)
        if (todoBatch.length > 1 && enableParallel) {
          log.info(`⚡ Processing ${todoBatch.length} todos in parallel`, {
            taskId: input.taskId,
            todoIds: todoBatch.map((t) => t.id),
          });
          
          // Process todos in parallel using Promise.all
          const batchPromises = todoBatch.map(async (todo) => {
            let retried = false;
            
            // Verify dependencies
            const depCheck = await checkTodoDependenciesActivity(input.workspacePath, todo.id);
            if (!depCheck.hasAllDependenciesCompleted) {
              return { completed: false, retried: false };
            }

            // Mark in_progress
            await updateTodoStatusActivity(input.workspacePath, todo.id, 'in_progress');
            
            const todoPrompt = `Complete the following todo:\n\n**Todo**: ${todo.title}\n${todo.priority ? `**Priority**: ${todo.priority}` : ''}\n\nWork on this todo item. When you complete it, mark it as completed using the MCP todo server.`;
            
            // Retry logic
            let attempt = 0;
            const maxAttempts = enableRetry ? maxRetries + 1 : 1;
            
            while (attempt < maxAttempts) {
              attempt++;
              if (attempt > 1) {
                retried = true;
                const currentRetryCount = todoRetryCount.get(todo.id) || 0;
                todoRetryCount.set(todo.id, currentRetryCount + 1);
                const backoffDelay = retryDelayMs * Math.pow(2, currentRetryCount);
                await sleep(backoffDelay);
              }

              try {
                // Use agent workspace for agent execution (same workspace as agent coordination)
                const responseResult = await getAgentResponseActivity(todoPrompt, agentWorkspacePath || input.workspacePath, {
                  timeout: 10 * 60 * 1000,
                  taskId: input.taskId,
                  projectWorkspacePath: input.workspacePath, // Pass project workspace for database operations
                  resumeSessionId: input.resumeSessionId,
                });
                const response = typeof responseResult === 'string' ? responseResult : responseResult.text;

                // Use project workspace for database operations
                const verification = await verifyTodoCompletionActivity(input.workspacePath, todo.id, response);
                
                if (verification.isCompleted) {
                  // Use project workspace for database operations
                  await updateTodoStatusActivity(input.workspacePath, todo.id, 'completed');
                  todoRetryCount.delete(todo.id);
                  
                  // Commit and push changes after todo completion
                  try {
                    log.info('💾 Committing and pushing changes for completed todo', {
                      taskId: input.taskId,
                      todoId: todo.id,
                      todoTitle: todo.title,
                      agentWorkspacePath: agentWorkspacePath || input.workspacePath,
                    });
                    
                    await commitAndPushTodoChangesActivity(
                      agentWorkspacePath || input.workspacePath, // Use agent workspace for git operations
                      todo.title,
                      input.taskId,
                      taskGithubIssueNumber
                    );
                    
                    log.info('✅ Successfully committed and pushed changes for todo', {
                      taskId: input.taskId,
                      todoId: todo.id,
                      todoTitle: todo.title,
                    });
                  } catch (commitError: any) {
                    // Don't fail the todo completion if commit/push fails
                    log.warn('⚠️  Failed to commit/push changes for todo, but todo is marked as completed', {
                      taskId: input.taskId,
                      todoId: todo.id,
                      error: commitError.message,
                    });
                  }
                  
                  return { completed: true, retried };
                } else if (enableRetry && attempt < maxAttempts) {
                  continue; // Retry
                } else {
                  return { completed: false, retried };
                }
              } catch (error: any) {
                if (enableRetry && attempt < maxAttempts) {
                  continue; // Retry
                } else {
                  // Use project workspace for database operations
                  await updateTodoStatusActivity(input.workspacePath, todo.id, 'blocked');
                  return { completed: false, retried };
                }
              }
            }
            
            return { completed: false, retried };
          });
          
          const batchResults = await Promise.all(batchPromises);
          const batchCompleted = batchResults.filter((r) => r.completed).length;
          const batchRetried = batchResults.filter((r) => r.retried).length;
          
          completedTodos += batchCompleted;
          retriedTodos += batchRetried;
          parallelProcessed += todoBatch.length;
          
          log.info(`✅ Parallel batch completed: ${batchCompleted}/${todoBatch.length}`, {
            taskId: input.taskId,
            completed: batchCompleted,
            retried: batchRetried,
          });
        } else {
          // Sequential processing
          for (const todo of todoBatch) {
            let retried = false;
            
            // Verify dependencies
            const depCheck = await checkTodoDependenciesActivity(input.workspacePath, todo.id);
            if (!depCheck.hasAllDependenciesCompleted) {
              log.info(`⏸️  Skipping todo (dependencies not completed): ${todo.title}`, {
                taskId: input.taskId,
                todoId: todo.id,
              });
              continue;
            }

            log.info(`📝 Processing todo: ${todo.title}`, {
              taskId: input.taskId,
              todoId: todo.id,
              priority: todo.priority,
              agentWorkspacePath: agentWorkspacePath || input.workspacePath,
              projectWorkspacePath: input.workspacePath,
            });

            // Mark in_progress
            await updateTodoStatusActivity(input.workspacePath, todo.id, 'in_progress');
            
            const todoPrompt = `Complete the following todo:\n\n**Todo**: ${todo.title}\n${todo.priority ? `**Priority**: ${todo.priority}` : ''}\n\nWork on this todo item. When you complete it, mark it as completed using the MCP todo server.`;
            
            // Retry logic
            let attempt = 0;
            const maxAttempts = enableRetry ? maxRetries + 1 : 1;
            let todoCompleted = false;
            
            while (attempt < maxAttempts && !todoCompleted) {
              attempt++;
              const currentRetryCount = todoRetryCount.get(todo.id) || 0;
              
              if (attempt > 1) {
                retried = true;
                todoRetryCount.set(todo.id, currentRetryCount + 1);
                log.info(`🔄 Retrying todo (attempt ${attempt}/${maxAttempts}): ${todo.title}`, {
                  taskId: input.taskId,
                  todoId: todo.id,
                  retryCount: currentRetryCount + 1,
                });
                const backoffDelay = retryDelayMs * Math.pow(2, currentRetryCount);
                await sleep(backoffDelay);
              }

              try {
                log.info(`🤖 Executing agent for todo: ${todo.title}`, {
                  taskId: input.taskId,
                  todoId: todo.id,
                  attempt,
                  agentWorkspacePath: agentWorkspacePath || input.workspacePath,
                  projectWorkspacePath: input.workspacePath,
                });

                // Use agent workspace for agent execution (same workspace as agent coordination)
                const responseResult = await getAgentResponseActivity(todoPrompt, agentWorkspacePath || input.workspacePath, {
                  timeout: 10 * 60 * 1000,
                  taskId: input.taskId,
                  projectWorkspacePath: input.workspacePath, // Pass project workspace for database operations
                  resumeSessionId: input.resumeSessionId,
                });
                const response = typeof responseResult === 'string' ? responseResult : responseResult.text;

                log.info(`✅ Agent completed for todo: ${todo.title}`, {
                  taskId: input.taskId,
                  todoId: todo.id,
                  responseLength: response?.length || 0,
                });

                const verification = await verifyTodoCompletionActivity(input.workspacePath, todo.id, response);
                
                if (verification.isCompleted) {
                  await updateTodoStatusActivity(input.workspacePath, todo.id, 'completed');
                  todoRetryCount.delete(todo.id);
                  completedTodos++;
                  todoCompleted = true;
                  
                  log.info(`✅ Todo verified and completed: ${todo.title}`, {
                    taskId: input.taskId,
                    todoId: todo.id,
                    verifiedBy: verification.verifiedBy,
                    attempts: attempt,
                  });
                  
                  // Commit and push changes after todo completion
                  try {
                    log.info('💾 Committing and pushing changes for completed todo', {
                      taskId: input.taskId,
                      todoId: todo.id,
                      todoTitle: todo.title,
                      agentWorkspacePath: agentWorkspacePath || input.workspacePath,
                    });
                    
                    const commitResult = await commitAndPushTodoChangesActivity(
                      agentWorkspacePath || input.workspacePath, // Use agent workspace for git operations
                      todo.title,
                      input.taskId,
                      taskGithubIssueNumber
                    );
                    
                    log.info('✅ Successfully committed and pushed changes for todo', {
                      taskId: input.taskId,
                      todoId: todo.id,
                      todoTitle: todo.title,
                      committed: commitResult.committed,
                      pushed: commitResult.pushed,
                      commitMessage: commitResult.commitMessage,
                      branch: commitResult.branch,
                    });
                  } catch (commitError: any) {
                    // Don't fail the todo completion if commit/push fails
                    log.warn('⚠️  Failed to commit/push changes for todo, but todo is marked as completed', {
                      taskId: input.taskId,
                      todoId: todo.id,
                      error: commitError.message,
                    });
                  }
                } else if (enableRetry && attempt < maxAttempts) {
                  log.warn(`⚠️ Todo completion not verified, will retry: ${todo.title}`, {
                    taskId: input.taskId,
                    todoId: todo.id,
                    reason: verification.reason,
                    attempt,
                  });
                  // Continue to retry
                } else {
                  log.info(`⏳ Keeping todo as in_progress, waiting for MCP update`, {
                    taskId: input.taskId,
                    todoId: todo.id,
                  });
                  break;
                }
              } catch (error: any) {
                log.error(`❌ Error processing todo: ${todo.title}`, {
                  taskId: input.taskId,
                  todoId: todo.id,
                  error: error.message,
                  attempt,
                });

                if (enableRetry && attempt < maxAttempts) {
                  log.info(`🔄 Will retry after error: ${todo.title}`, {
                    taskId: input.taskId,
                    todoId: todo.id,
                    nextAttempt: attempt + 1,
                  });
                  // Continue to retry
                } else {
                  await updateTodoStatusActivity(input.workspacePath, todo.id, 'blocked');
                  log.info(`🚫 Todo marked as blocked: ${todo.title}`, {
                    taskId: input.taskId,
                    todoId: todo.id,
                    reason: error.message,
                    attempts: attempt,
                  });
                  break;
                }
              }
            }
            
            if (retried) {
              retriedTodos++;
            }
          }
        }
      }

      // Small delay between batches
      await sleep(1000);
    }

    // Max iterations reached
    log.warn('⚠️  Max iterations reached', {
      taskId: input.taskId,
      iterations,
      completedTodos,
      totalTodos,
    });

    return {
      success: false,
      completedTodos,
      totalTodos,
      iterations,
      parallelProcessed: enableParallel ? parallelProcessed : undefined,
      retriedTodos: enableRetry ? retriedTodos : undefined,
      error: 'Max iterations reached',
    };
  } catch (error: any) {
    log.error('❌ Todo loop workflow failed', {
      taskId: input.taskId,
      error: error.message,
      iterations,
    });

    return {
      success: false,
      completedTodos,
      totalTodos,
      iterations,
      parallelProcessed: enableParallel ? parallelProcessed : undefined,
      retriedTodos: enableRetry ? retriedTodos : undefined,
      error: error.message,
    };
  }
}
