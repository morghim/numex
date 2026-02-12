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
import type * as buildActivities from '../activities/build.activities.js';

const {
  getPendingTodosActivity,
  getReadyTodosActivity,
  updateTodoStatusActivity,
  checkTodosCompletionActivity,
  checkTodoDependenciesActivity,
  getTodosByTaskActivity,
  resetStaleTodosActivity,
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
  retry: { maximumAttempts: 1 },
});

const {
  commitAndPushTodoChangesActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '5 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  runTargetedBuildCheckActivity,
} = proxyActivities<typeof buildActivities>({
  startToCloseTimeout: '12 minutes',
  retry: { maximumAttempts: 1 },
});

const MAX_BUILD_FIX_ATTEMPTS = 3;
const BUILD_CHECK_TIMEOUT_MS = 10 * 60 * 1000;

function buildFixPrompt(
  changedFiles: string[],
  tsFiles: string[],
  errorOutput: string,
  attempt: number,
  maxAttempts: number
): string {
  const filesList = tsFiles.length > 0
    ? tsFiles.map(f => `- \`${f}\``).join('\n')
    : changedFiles.map(f => `- \`${f}\``).join('\n');

  return [
    `The **TypeScript type-check** on your changed files has **failed** (attempt ${attempt}/${maxAttempts}).`,
    'Your task: **fix the build errors** by editing the necessary files in this workspace.',
    'Do NOT only add a todo or describe the fix — actually edit the code so the type-check passes.',
    'Do NOT run tsc or yarn build yourself; the workflow will re-run it after you finish.',
    '',
    '### Changed files being checked',
    filesList,
    '',
    '### Type-check error output',
    '```',
    errorOutput.length > 6000 ? errorOutput.slice(0, 6000) + '\n...(truncated)' : errorOutput,
    '```',
    '',
    '### Instructions',
    '1. Read the error output above carefully — it tells you the exact file(s) and line(s).',
    '2. Apply the minimal code changes to fix the type errors.',
    '3. Reply briefly with what you changed (file names and a one-line summary).',
    '',
    '⛔ STRICT RULE: You MUST ONLY edit files inside your current workspace. NEVER edit files outside it. NEVER `cd` to a different directory.',
  ].join('\n');
}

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
  buildVerification?: {
    passed: boolean;
    fixAttempts: number;
    fixedOnAttempt?: number;
    changedFiles: string[];
    checkedFiles: string[];
  };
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
  let noProgressIterations = 0; // Track consecutive iterations with no progress for deadlock detection
  let lastCompletedSnapshot = 0; // Snapshot of completedTodos to detect progress
  
  // Track retry attempts per todo
  const todoRetryCount = new Map<string, number>();
  const MAX_NO_PROGRESS_ITERATIONS = 5; // After this many stuck iterations, force-reset in_progress todos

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
        log.error('❌ Task not assigned to agent — cannot resolve agent workspace. Refusing to run in project root.', {
          taskId: input.taskId,
          hasAssignedAgent: !!task?.assignedAgent,
        });
        return {
          success: false,
          completedTodos: 0,
          totalTodos: 0,
          iterations: 0,
          error: 'Cannot resolve agent workspace: task has no assigned agent. Refusing to run in project root.',
        };
      }
    }
  } catch (error: any) {
    if (!agentWorkspacePath) {
      log.error('❌ Failed to get agent workspace and no fallback available. Refusing to run in project root.', {
        taskId: input.taskId,
        error: error.message,
      });
      return {
        success: false,
        completedTodos: 0,
        totalTodos: 0,
        iterations: 0,
        error: `Cannot resolve agent workspace: ${error.message}. Refusing to run in project root.`,
      };
    }
    // agentWorkspacePath was already set (e.g. from parent), so we can continue
    log.warn('⚠️ Failed to get task details, but agent workspace was provided by parent — continuing', {
      taskId: input.taskId,
      agentWorkspacePath,
      error: error.message,
    });
  }

  // At this point agentWorkspacePath MUST be set. If it's still null, something is very wrong.
  if (!agentWorkspacePath) {
    log.error('❌ CRITICAL: agentWorkspacePath is null after resolution. This should never happen.');
    return {
      success: false,
      completedTodos: 0,
      totalTodos: 0,
      iterations: 0,
      error: 'CRITICAL: agentWorkspacePath is null after resolution — refusing to proceed.',
    };
  }

  // Safety check: agentWorkspacePath must NOT equal the project workspace
  if (agentWorkspacePath === input.workspacePath) {
    log.error('❌ SAFETY: agentWorkspacePath equals project workspacePath — agent would edit the main repo!', {
      taskId: input.taskId,
      agentWorkspacePath,
      projectWorkspacePath: input.workspacePath,
    });
    return {
      success: false,
      completedTodos: 0,
      totalTodos: 0,
      iterations: 0,
      error: 'SAFETY: agentWorkspacePath equals project workspacePath — refusing to run agent in main repo.',
    };
  }

  log.info('✅ Agent workspace resolved and validated', {
    taskId: input.taskId,
    agentWorkspacePath,
    projectWorkspacePath: input.workspacePath,
  });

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

      // Reset stale in_progress todos back to pending (prevents deadlocks from crashed agents)
      try {
        const { resetCount } = await resetStaleTodosActivity(
          input.workspacePath,
          input.taskId,
          10 // 10 minutes threshold
        );
        if (resetCount > 0) {
          log.info(`♻️ Reset ${resetCount} stale in_progress todos back to pending`, {
            taskId: input.taskId,
            resetCount,
            iteration: iterations,
          });
        }
      } catch (resetError: any) {
        log.warn('⚠️ Failed to reset stale todos, continuing', {
          taskId: input.taskId,
          error: resetError.message,
        });
      }

      // Deadlock detection: if no progress for MAX_NO_PROGRESS_ITERATIONS, force-reset ALL in_progress todos
      if (iterations > 1) {
        const allTodosCheck = await getTodosByTaskActivity(input.workspacePath, input.taskId);
        const currentCompleted = allTodosCheck.filter(t => t.status === 'completed').length;
        if (currentCompleted === lastCompletedSnapshot) {
          noProgressIterations++;
          log.warn(`⚠️ No progress detected (${noProgressIterations}/${MAX_NO_PROGRESS_ITERATIONS})`, {
            taskId: input.taskId,
            completedTodos: currentCompleted,
            totalTodos: allTodosCheck.length,
            inProgressCount: allTodosCheck.filter(t => t.status === 'in_progress').length,
          });

          if (noProgressIterations >= MAX_NO_PROGRESS_ITERATIONS) {
            // Force-reset ALL in_progress todos regardless of staleness
            log.warn('🔄 DEADLOCK DETECTED: Force-resetting ALL in_progress todos to pending', {
              taskId: input.taskId,
              noProgressIterations,
            });
            try {
              const { resetCount } = await resetStaleTodosActivity(
                input.workspacePath,
                input.taskId,
                0 // 0 minutes = reset ALL in_progress regardless of age
              );
              log.info(`♻️ Force-reset ${resetCount} in_progress todos`, {
                taskId: input.taskId,
                resetCount,
              });
              noProgressIterations = 0; // Reset counter after force-reset
            } catch (forceResetError: any) {
              log.warn('⚠️ Failed to force-reset in_progress todos', {
                taskId: input.taskId,
                error: forceResetError.message,
              });
            }
          }
        } else {
          noProgressIterations = 0; // Progress made, reset counter
        }
        lastCompletedSnapshot = currentCompleted;
      }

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

          // Build verification — check all changed files before transitioning to TESTING
          log.info('🔨 Running build verification after all todos completed', {
            taskId: input.taskId,
            agentWorkspacePath,
          });

          let buildVerification: {
            passed: boolean;
            fixAttempts: number;
            fixedOnAttempt?: number;
            changedFiles: string[];
            checkedFiles: string[];
          } | undefined;

          try {
            let buildResult = await runTargetedBuildCheckActivity({
              workspacePath: agentWorkspacePath,
              timeoutMs: BUILD_CHECK_TIMEOUT_MS,
            });

            if (buildResult.skipped) {
              log.info('⏭️ Build check skipped — no TypeScript files changed', {
                taskId: input.taskId,
                changedFiles: buildResult.changedFiles,
              });
              buildVerification = {
                passed: true,
                fixAttempts: 0,
                changedFiles: buildResult.changedFiles,
                checkedFiles: [],
              };
            } else if (buildResult.ok) {
              log.info('✅ Build verification passed after all todos', {
                taskId: input.taskId,
                checkedFiles: buildResult.tsFiles.length,
                changedFiles: buildResult.changedFiles.length,
              });
              buildVerification = {
                passed: true,
                fixAttempts: 0,
                changedFiles: buildResult.changedFiles,
                checkedFiles: buildResult.tsFiles,
              };
            } else {
              // Build failed — enter fix loop
              log.warn('⚠️ Build check failed after todos, entering fix loop', {
                taskId: input.taskId,
                failedFiles: buildResult.tsFiles,
                errorLength: (buildResult.stderr || '').length,
              });

              let fixAttempt = 0;
              let buildFixed = false;

              while (fixAttempt < MAX_BUILD_FIX_ATTEMPTS && !buildFixed) {
                fixAttempt++;

                const errorOutput = [buildResult.stdout, buildResult.stderr]
                  .filter(Boolean)
                  .join('\n\n');

                const fixPromptText = buildFixPrompt(
                  buildResult.changedFiles,
                  buildResult.tsFiles,
                  errorOutput,
                  fixAttempt,
                  MAX_BUILD_FIX_ATTEMPTS
                );

                log.info(`🔧 Build fix attempt ${fixAttempt}/${MAX_BUILD_FIX_ATTEMPTS}`, {
                  taskId: input.taskId,
                  failedFiles: buildResult.tsFiles,
                });

                // Tell agent to fix — same workspace, same session for full context
                try {
                  const fixResult = await getAgentResponseActivity(
                    fixPromptText,
                    agentWorkspacePath,
                    {
                      timeout: 10 * 60 * 1000,
                      modelStage: 'coding',
                      taskId: input.taskId,
                      resumeSessionId: input.resumeSessionId,
                    }
                  );
                  const fixResponse = typeof fixResult === 'string' ? fixResult : fixResult.text;
                  log.info('✅ Agent fix attempt completed', {
                    taskId: input.taskId,
                    attempt: fixAttempt,
                    responseLength: fixResponse?.length || 0,
                  });
                } catch (fixError: any) {
                  log.warn('⚠️ Agent fix attempt failed', {
                    taskId: input.taskId,
                    attempt: fixAttempt,
                    error: fixError.message,
                  });
                }

                // Re-run targeted build check (re-discovers changed files)
                buildResult = await runTargetedBuildCheckActivity({
                  workspacePath: agentWorkspacePath,
                  timeoutMs: BUILD_CHECK_TIMEOUT_MS,
                });

                if (buildResult.ok || buildResult.skipped) {
                  buildFixed = true;
                  log.info(`✅ Build fixed on attempt ${fixAttempt}`, {
                    taskId: input.taskId,
                    attempt: fixAttempt,
                  });
                } else {
                  log.warn(`❌ Build still failing after attempt ${fixAttempt}`, {
                    taskId: input.taskId,
                    attempt: fixAttempt,
                  });
                }
              }

              buildVerification = {
                passed: buildFixed,
                fixAttempts: fixAttempt,
                fixedOnAttempt: buildFixed ? fixAttempt : undefined,
                changedFiles: buildResult.changedFiles,
                checkedFiles: buildResult.tsFiles,
              };

              log.info('🔨 Build verification completed', {
                taskId: input.taskId,
                passed: buildFixed,
                fixAttempts: fixAttempt,
              });
            }
          } catch (buildError: any) {
            log.warn('⚠️ Build verification failed (non-fatal), continuing to TESTING', {
              taskId: input.taskId,
              error: buildError.message,
            });
            buildVerification = undefined;
          }

          // Final safety commit/push for any residual changes (e.g. build-fix edits)
          try {
            log.info('💾 Finalizing workspace changes before TESTING transition', {
              taskId: input.taskId,
              agentWorkspacePath,
            });

            const finalCommitResult = await commitAndPushTodoChangesActivity(
              agentWorkspacePath,
              `final agent changes for task ${input.taskId}`,
              input.taskId,
              taskGithubIssueNumber
            );

            if (finalCommitResult.committed) {
              log.info('✅ Final todo-loop commit completed', {
                taskId: input.taskId,
                pushed: finalCommitResult.pushed,
                commitMessage: finalCommitResult.commitMessage,
                branch: finalCommitResult.branch,
              });
            } else {
              log.info('ℹ️ No residual changes to commit before TESTING', {
                taskId: input.taskId,
              });
            }
          } catch (commitError: any) {
            log.warn('⚠️ Final commit/push failed before TESTING (non-fatal)', {
              taskId: input.taskId,
              error: commitError.message,
            });
          }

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
            buildVerification,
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
            
            const todoPrompt = `Complete the following todo:\n\n**Todo**: ${todo.title}\n${todo.priority ? `**Priority**: ${todo.priority}` : ''}\n\nWork on this todo item. When you complete it, mark it as completed using the MCP todo server.\n\n⛔ STRICT RULE: You MUST ONLY edit files inside your workspace: \`${agentWorkspacePath}\`. NEVER edit files outside this path. NEVER \`cd\` to a different directory.`;
            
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
                const responseResult = await getAgentResponseActivity(todoPrompt, agentWorkspacePath, {
                  timeout: 10 * 60 * 1000,
                  modelStage: 'coding',
                  taskId: input.taskId,
                  resumeSessionId: input.resumeSessionId,
                });
                const response = typeof responseResult === 'string' ? responseResult : responseResult.text;

                // Use workspace for database operations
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
                      agentWorkspacePath,
                    });
                    
                    await commitAndPushTodoChangesActivity(
                      agentWorkspacePath, // Use agent workspace for git operations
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
              agentWorkspacePath,
              projectWorkspacePath: input.workspacePath,
            });

            // Mark in_progress
            await updateTodoStatusActivity(input.workspacePath, todo.id, 'in_progress');
            
            const todoPrompt = `Complete the following todo:\n\n**Todo**: ${todo.title}\n${todo.priority ? `**Priority**: ${todo.priority}` : ''}\n\nWork on this todo item. When you complete it, mark it as completed using the MCP todo server.\n\n⛔ STRICT RULE: You MUST ONLY edit files inside your workspace: \`${agentWorkspacePath}\`. NEVER edit files outside this path. NEVER \`cd\` to a different directory.`;
            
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
                  agentWorkspacePath,
                  projectWorkspacePath: input.workspacePath,
                });

                const responseResult = await getAgentResponseActivity(todoPrompt, agentWorkspacePath, {
                  timeout: 10 * 60 * 1000,
                  modelStage: 'coding',
                  taskId: input.taskId,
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
                      agentWorkspacePath,
                    });
                    
                    const commitResult = await commitAndPushTodoChangesActivity(
                      agentWorkspacePath, // Use agent workspace for git operations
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
