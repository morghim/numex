/**
 * Agent Coordination Workflow
 * Coordinates multiple agents working on related tasks
 */

import { proxyActivities, log, condition } from '@temporalio/workflow';
import type { Task } from '../../database/repositories/task.repository';
import type * as agentActivities from '../activities/agent.activities';
import type * as taskActivities from '../activities/task.activities';
import type * as kbActivities from '../activities/knowledge-base.activities';
import type * as fileActivities from '../activities/file.activities';
import type * as agentWorkspaceActivities from '../activities/agent-workspace.activities';
import type * as githubActivities from '../activities/github.activities';

const {
  matchAgentToTaskActivity,
  getAgentResponseActivity,
  getAgentByTypeActivity,
} = proxyActivities<typeof agentActivities>({
  startToCloseTimeout: '10 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  getTaskActivity,
  assignTaskActivity,
  updateTaskStateActivity,
} = proxyActivities<typeof taskActivities>({
  startToCloseTimeout: '1 minute',
});

const {
  getTaskContextActivity,
  addKnowledgeEntryActivity,
} = proxyActivities<typeof kbActivities>({
  startToCloseTimeout: '2 minutes',
});

const {
  createWorkspaceSnapshotActivity,
} = proxyActivities<typeof fileActivities>({
  startToCloseTimeout: '5 minutes',
});

const {
  createAgentWorkspaceActivity,
  getAgentWorkspaceActivity,
  cleanupAgentWorkspaceActivity,
} = proxyActivities<typeof agentWorkspaceActivities>({
  startToCloseTimeout: '5 minutes',
});

const {
  createDraftPullRequestActivity,
  createIssueCommentActivity,
  getProjectRepoActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '5 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

function truncateText(text: string | null | undefined, max = 220): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

function determineIsShortTask(task: Task): boolean {
  const filesToTouch = (task.filesToModify?.length || 0) + (task.filesToRead?.length || 0);
  const hasDeps = (task.dependencies?.length || 0) + (task.blockers?.length || 0) > 0;
  const descriptionLength = task.description?.length || 0;
  return filesToTouch <= 1 && !hasDeps && descriptionLength < 500;
}

function buildPlanLines(task: Task, isShortTask: boolean): string[] {
  const lines: string[] = [];
  if (task.description) {
    lines.push(`Context: ${truncateText(task.description, 240)}`);
  }
  if (task.filesToModify?.length) {
    lines.push(`Modify: ${task.filesToModify.join(', ')}`);
  }
  if (task.filesToRead?.length) {
    lines.push(`Inspect: ${task.filesToRead.join(', ')}`);
  }
  lines.push('Commit style: conventional commits, small and reviewable.');
  lines.push(isShortTask ? 'Short task: commit directly without PR.' : 'Long task: create draft PR after first commit.');
  if (task.githubIssueNumber) {
    lines.push(`Link work to issue #${task.githubIssueNumber}.`);
  }
  return lines;
}

function formatPlan(planLines: string[]): string {
  if (!planLines.length) {
    return '- Investigate and implement according to task scope.';
  }
  return planLines.map((line) => `- ${line}`).join('\n');
}

function buildStartComment(options: {
  agentName: string;
  agentType: string;
  task: Task;
  workspaceLabel: string;
  isShortTask: boolean;
  planLines: string[];
}): string {
  const mode = options.isShortTask ? 'Short task (commit only)' : 'Long task (PR after first commit)';
  return [
    '🤖 **Agent Started**',
    '',
    `- Agent: ${options.agentName} (${options.agentType})`,
    `- Task: ${options.task.title}`,
    `- Mode: ${mode}`,
    `- Workspace: \`${options.workspaceLabel}\``,
    '- Plan:',
    formatPlan(options.planLines),
  ].join('\n');
}

function buildCompletionComment(options: {
  agentName: string;
  agentType: string;
  task: Task;
  isShortTask: boolean;
  prInfo?: { number: number; url: string; title: string } | null;
  responseSnippet?: string;
}): string {
  const mode = options.isShortTask ? 'Short task (commit only)' : 'Long task (PR after first commit)';
  const prLine = options.prInfo
    ? `- PR: #${options.prInfo.number} (${options.prInfo.title}) — ${options.prInfo.url}`
    : options.isShortTask
    ? '- PR: not created (short task)'
    : '- PR: not created (no changes or skipped)';

  const details = options.responseSnippet ? `- Notes: ${options.responseSnippet}` : undefined;

  return [
    '✅ **Agent Completed**',
    '',
    `- Agent: ${options.agentName} (${options.agentType})`,
    `- Task: ${options.task.title}`,
    `- Mode: ${mode}`,
    prLine,
    details,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildErrorComment(options: {
  agentName: string;
  agentType: string;
  taskTitle: string;
  errorMessage: string;
  workspaceLabel?: string;
}): string {
  return [
    '❌ **Agent Error**',
    '',
    `- Agent: ${options.agentName} (${options.agentType})`,
    `- Task: ${options.taskTitle}`,
    options.workspaceLabel ? `- Workspace: \`${options.workspaceLabel}\`` : '',
    '',
    `**Error:** ${options.errorMessage}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export interface AgentCoordinationInput {
  workspacePath: string;
  taskId: string;
  prompt: string;
}

export interface AgentCoordinationOutput {
  success: boolean;
  sessionId: string | null;
  response?: string;
  error?: string;
  prInfo?: {
    number: number;
    url: string;
    title: string;
  };
}

/**
 * Agent coordination workflow
 * Assigns task to agent, creates workspace, executes, and updates
 */
export async function agentCoordinationWorkflow(
  input: AgentCoordinationInput
): Promise<AgentCoordinationOutput> {
  log.info('Starting agent coordination workflow', { taskId: input.taskId });

  let githubRepo: string | null = null;
  let githubIssueNumber: number | null = null;
  let agentName = 'Unknown Agent';
  let agentType = 'unknown';
  let workspaceLabel: string | undefined;

  try {
    // Get task details
    log.info('📋 Step 1: Getting task details', { taskId: input.taskId });
    const task = await getTaskActivity(input.workspacePath, input.taskId);
    if (!task) {
      log.error('❌ Task not found', { taskId: input.taskId });
      return {
        success: false,
        sessionId: null,
        error: 'Task not found',
      };
    }
    log.info('✅ Task loaded', { 
      taskId: input.taskId, 
      title: task.title, 
      state: task.state 
    });

    log.info('📊 Step 2: Analyzing task type', { taskId: input.taskId });
    const isShortTask = determineIsShortTask(task as Task);
    const planLines = buildPlanLines(task as Task, isShortTask);
    log.info('✅ Task classified', { 
      taskId: input.taskId, 
      isShortTask, 
      taskType: isShortTask ? 'SHORT (commit only)' : 'LONG (will create PR)' 
    });

    // Preload GitHub repo info (if available) via Activity (workflow-safe)
    githubIssueNumber = task.githubIssueNumber || null;
    githubRepo = null;
    if (githubIssueNumber) {
      try {
        githubRepo = await getProjectRepoActivity(input.workspacePath);
      } catch (repoError: any) {
        log.warn('Could not load GitHub repo for task', {
          taskId: input.taskId,
          error: repoError?.message,
        });
      }
    }

    // Match agent to task
    log.info('🤖 Step 3: Matching agent to task', { taskId: input.taskId });
    const matchResult = await matchAgentToTaskActivity(input.workspacePath, task);
    const agentId = matchResult.agentId || matchResult.agent?.id;
    if (!agentId) {
      log.error('❌ No suitable agent found', {
        taskId: input.taskId,
        reason: matchResult.reason,
        score: matchResult.score,
      });
      return {
        success: false,
        sessionId: null,
        error: `No suitable agent found: ${matchResult.reason}`,
      };
    }

    log.info('✅ Agent matched successfully', {
      taskId: input.taskId,
      agentId: agentId,
      agentName: matchResult.agent?.name || 'Unknown',
      agentType: matchResult.agent?.type || 'Unknown',
      score: matchResult.score,
      reason: matchResult.reason,
    });

    // Assign task to agent
    log.info('📌 Step 4: Assigning task to agent', { taskId: input.taskId, agentId });
    await assignTaskActivity(input.workspacePath, input.taskId, agentId);
    log.info('✅ Task assigned to agent', { taskId: input.taskId, agentId });

    // Update task state to in_progress
    log.info('🔄 Step 5: Updating task state to IN_PROGRESS', { taskId: input.taskId });
    await updateTaskStateActivity(input.workspacePath, input.taskId, 'in_progress');
    log.info('✅ Task state updated to IN_PROGRESS', { taskId: input.taskId });

    // Get task context from knowledge base
    log.info('📚 Step 6: Loading knowledge base context', { taskId: input.taskId });
    const context = await getTaskContextActivity(input.workspacePath, input.taskId);
    log.info('✅ Context loaded', { 
      taskId: input.taskId, 
      contextEntries: context.length 
    });
    
    // Build enhanced prompt with context
    let enhancedPrompt = input.prompt;
    if (context.length > 0) {
      const contextInfo = context
        .map((entry: any) => {
          return `[${entry.contentType.toUpperCase()}] ${JSON.stringify(entry.content, null, 2)}`;
        })
        .join('\n\n');
      enhancedPrompt = `${input.prompt}\n\n=== CONTEXT FROM KNOWLEDGE BASE ===\n${contextInfo}`;
      log.info('✅ Enhanced prompt built with context', { 
        taskId: input.taskId, 
        originalLength: input.prompt.length,
        enhancedLength: enhancedPrompt.length 
      });
    } else {
      log.info('ℹ️ No context found, using original prompt', { taskId: input.taskId });
    }

    const workflowGuidance: string[] = [
      'Use conventional commits with clear scope and small, reviewable changes.',
      isShortTask
        ? 'This is a short task: implement the plan and commit directly without creating a PR.'
        : 'This is a longer/complex task: create a draft PR after the first commit and continue pushing small commits linked to the issue.',
    ];
    if (githubIssueNumber) {
      workflowGuidance.push(`Reference issue #${githubIssueNumber} in commits and PR title/body.`);
    }
    enhancedPrompt = `${enhancedPrompt}\n\n=== WORKFLOW RULES ===\n${workflowGuidance.join('\n')}`;

    // Get agent details - we need to get agent by ID, not by type
    // Since we have agentId from match, we'll get the agent from the task after assignment
    // For now, we'll get agent type from the match result or task
    // Note: We need agent type for workspace naming, so we'll get it from the assigned task
    const assignedTask = await getTaskActivity(input.workspacePath, input.taskId);
    if (!assignedTask || !assignedTask.assignedAgent) {
      return {
        success: false,
        sessionId: null,
        error: 'Task not assigned to agent',
      };
    }
    
    // Get agent by ID from service (we'll need to add this or use a workaround)
    // For now, let's get agent type from task's agent info if available
    agentType = assignedTask.agent?.type || 'unknown';
    agentName = assignedTask.agent?.name || 'Unknown Agent';

    // Create agent-specific workspace (each agent gets its own isolated workspace)
    log.info('📁 Step 7: Getting or creating agent workspace', { 
      taskId: input.taskId, 
      agentId 
    });
    let agentWorkspacePath = await getAgentWorkspaceActivity(
      input.workspacePath,
      agentId,
      input.taskId
    );

    if (!agentWorkspacePath) {
      // Create new agent-specific workspace
      log.info('📦 Creating new agent-specific workspace', {
        agentId: agentId,
        agentType: agentType,
        taskId: input.taskId,
      });
      
      agentWorkspacePath = await createAgentWorkspaceActivity(
        input.workspacePath,
        agentId,
        agentType,
        input.taskId,
        task.sessionId || undefined
      );
      
      log.info('✅ Agent workspace created', { 
        workspacePath: agentWorkspacePath,
        taskId: input.taskId 
      });
    } else {
      log.info('✅ Using existing agent workspace', { 
        workspacePath: agentWorkspacePath,
        taskId: input.taskId 
      });
    }

    const workspaceLabel = agentWorkspacePath.split('/').pop() || agentWorkspacePath;
    if (githubRepo && githubIssueNumber) {
      const startComment = buildStartComment({
        agentName,
        agentType,
        task: task as Task,
        workspaceLabel,
        isShortTask,
        planLines,
      });
      await createIssueCommentActivity(githubRepo, githubIssueNumber, startComment);
    }

    // Execute agent in its own isolated workspace
    log.info('🚀 Step 8: Starting agent execution', {
      taskId: input.taskId,
      agentId: agentId,
      agentName: agentName,
      agentType: agentType,
      workspacePath: agentWorkspacePath,
      isShortTask,
      timeout: '10 minutes',
    });
    log.info('⏳ Agent is now running...', { 
      taskId: input.taskId,
      status: 'EXECUTING',
      startTime: new Date().toISOString(),
    });
    
    const response = await getAgentResponseActivity(enhancedPrompt, agentWorkspacePath, {
      resumeSessionId: task.sessionId || undefined,
      timeout: 10 * 60 * 1000, // 10 minutes
    });

    log.info('✅ Agent execution completed', {
      taskId: input.taskId,
      agentId: agentId,
      responseLength: response?.length || 0,
      status: 'COMPLETED',
      endTime: new Date().toISOString(),
    });

    // Update task state to testing (or done if no testing needed)
    log.info('🔄 Step 9: Updating task state to TESTING', { taskId: input.taskId });
    await updateTaskStateActivity(input.workspacePath, input.taskId, 'testing');
    log.info('✅ Task state updated to TESTING', { taskId: input.taskId });

    // Create draft pull request after agent completes work (only for longer tasks)
    log.info('🔀 Step 10: Checking PR creation requirements', { 
      taskId: input.taskId,
      isShortTask,
      hasGitHubIssue: !!task.githubIssueNumber,
    });
    let prInfo: { number: number; url: string; title: string } | null = null;
    if (!isShortTask && task.githubIssueNumber) {
      try {
        log.info('📝 PR creation conditions met, proceeding...', {
          taskId: input.taskId,
          isShortTask: false,
          githubIssueNumber: task.githubIssueNumber,
        });
        
        // Get repo via Activity (workflow-safe)
        const repo = await getProjectRepoActivity(input.workspacePath);

        if (repo) {
          log.info('🔨 Creating draft pull request', {
            taskId: input.taskId,
            issueNumber: task.githubIssueNumber,
            agentType: agentType,
            repo: repo,
          });

          prInfo = await createDraftPullRequestActivity(
            repo,
            task.githubIssueNumber,
            agentWorkspacePath,
            {
              title: `[Draft] ${agentType} - ${task.title}`,
              body: `This PR addresses issue #${task.githubIssueNumber}.\n\n**Agent:** ${agentName} (${agentType})\n**Task:** ${task.title}\n\n**Note:** This is a draft PR created automatically. Please review and mark as ready when appropriate.`,
            }
          );

          if (prInfo) {
            log.info('✅ Draft pull request created successfully', {
              taskId: input.taskId,
              prNumber: prInfo.number,
              prUrl: prInfo.url,
              prTitle: prInfo.title,
            });
          } else {
            log.info('⚠️ No PR created (no changes detected in workspace)', { 
              taskId: input.taskId,
              workspacePath: agentWorkspacePath,
            });
          }
        } else {
          log.warn('⚠️ Cannot create PR: GitHub repo not found', { 
            taskId: input.taskId,
            workspacePath: input.workspacePath,
          });
        }
      } catch (prError: any) {
        // Don't fail the workflow if PR creation fails
        log.error('❌ Failed to create draft pull request', {
          taskId: input.taskId,
          error: prError.message,
          stack: prError.stack,
        });
      }
    } else {
      const reason = isShortTask ? 'short_task_commit_only' : 'no_github_issue_number';
      log.info('⏭️ Skipping PR creation', {
        taskId: input.taskId,
        reason: reason,
        isShortTask,
        hasGitHubIssue: !!task.githubIssueNumber,
        explanation: isShortTask 
          ? 'Short tasks commit directly to main branch (no PR needed)'
          : 'Task has no GitHub issue number (PR requires issue link)',
      });
    }

    if (githubRepo && githubIssueNumber) {
      const completionComment = buildCompletionComment({
        agentName,
        agentType,
        task: task as Task,
        isShortTask,
        prInfo,
        responseSnippet: truncateText(response, 600),
      });
      await createIssueCommentActivity(githubRepo, githubIssueNumber, completionComment);
    }

    log.info('🎉 Workflow completed successfully', { 
      taskId: input.taskId, 
      prCreated: !!prInfo,
      prNumber: prInfo?.number || null,
      agentName: agentName,
      agentType: agentType,
      finalState: 'TESTING',
    });

    return {
      success: true,
      sessionId: task.sessionId || null,
      response,
      prInfo: prInfo || undefined,
    };
  } catch (error: any) {
    log.error('❌ Workflow failed with error', { 
      error: error.message, 
      taskId: input.taskId,
      stack: error.stack,
      agentName: agentName || 'Unknown',
      agentType: agentType || 'Unknown',
    });
    
    // Update task state to blocked on error
    log.info('🔄 Updating task state to BLOCKED due to error', { taskId: input.taskId });
    try {
      await updateTaskStateActivity(input.workspacePath, input.taskId, 'blocked');
      log.info('✅ Task state updated to BLOCKED', { taskId: input.taskId });
    } catch (updateError: any) {
      log.warn('⚠️ Failed to update task state to BLOCKED', {
        taskId: input.taskId,
        error: updateError.message,
      });
    }

    if (githubRepo && githubIssueNumber) {
      const errorComment = buildErrorComment({
        agentName,
        agentType,
        taskTitle: `Task ${input.taskId}`,
        errorMessage: truncateText(error.message || String(error), 800),
        workspaceLabel,
      });
      try {
        await createIssueCommentActivity(githubRepo, githubIssueNumber, errorComment);
      } catch (commentError: any) {
        log.warn('Failed to post error comment to GitHub', {
          taskId: input.taskId,
          error: commentError?.message,
        });
      }
    }

    return {
      success: false,
      sessionId: null,
      error: error.message,
    };
  }
}
