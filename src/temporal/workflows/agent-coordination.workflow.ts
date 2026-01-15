/**
 * Agent Coordination Workflow
 * Coordinates multiple agents working on related tasks
 */

import { proxyActivities, log, condition } from '@temporalio/workflow';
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
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '5 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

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

  try {
    // Get task details
    const task = await getTaskActivity(input.workspacePath, input.taskId);
    if (!task) {
      return {
        success: false,
        sessionId: null,
        error: 'Task not found',
      };
    }

    // Match agent to task
    const matchResult = await matchAgentToTaskActivity(input.workspacePath, task);
    if (!matchResult.agentId) {
      return {
        success: false,
        sessionId: null,
        error: `No suitable agent found: ${matchResult.reason}`,
      };
    }

    log.info('Agent matched', {
      taskId: input.taskId,
      agentId: matchResult.agentId,
      score: matchResult.score,
    });

    // Assign task to agent
    await assignTaskActivity(input.workspacePath, input.taskId, matchResult.agentId);

    // Update task state to in_progress
    await updateTaskStateActivity(input.workspacePath, input.taskId, 'in_progress');

    // Get task context from knowledge base
    const context = await getTaskContextActivity(input.workspacePath, input.taskId);
    
    // Build enhanced prompt with context
    let enhancedPrompt = input.prompt;
    if (context.length > 0) {
      const contextInfo = context
        .map((entry: any) => {
          return `[${entry.contentType.toUpperCase()}] ${JSON.stringify(entry.content, null, 2)}`;
        })
        .join('\n\n');
      enhancedPrompt = `${input.prompt}\n\n=== CONTEXT FROM KNOWLEDGE BASE ===\n${contextInfo}`;
    }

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
    const agentType = assignedTask.agent?.type || 'unknown';
    const agentName = assignedTask.agent?.name || 'Unknown Agent';

    // Create agent-specific workspace (each agent gets its own isolated workspace)
    let agentWorkspacePath = await getAgentWorkspaceActivity(
      input.workspacePath,
      matchResult.agentId,
      input.taskId
    );

    if (!agentWorkspacePath) {
      // Create new agent-specific workspace
      log.info('Creating agent-specific workspace', {
        agentId: matchResult.agentId,
        agentType: agentType,
        taskId: input.taskId,
      });
      
      agentWorkspacePath = await createAgentWorkspaceActivity(
        input.workspacePath,
        matchResult.agentId,
        agentType,
        input.taskId,
        task.sessionId || undefined
      );
      
      log.info('Agent workspace created', { workspacePath: agentWorkspacePath });
    } else {
      log.info('Using existing agent workspace', { workspacePath: agentWorkspacePath });
    }

    // Execute agent in its own isolated workspace
    log.info('Executing agent in isolated workspace', {
      taskId: input.taskId,
      agentId: matchResult.agentId,
      agentType: agentType,
      workspacePath: agentWorkspacePath,
    });
    
    const response = await getAgentResponseActivity(enhancedPrompt, agentWorkspacePath, {
      resumeSessionId: task.sessionId || undefined,
      timeout: 10 * 60 * 1000, // 10 minutes
    });

    // Update task state to testing (or done if no testing needed)
    await updateTaskStateActivity(input.workspacePath, input.taskId, 'testing');

    // Create draft pull request after agent completes work
    let prInfo: { number: number; url: string; title: string } | null = null;
    if (task.githubIssueNumber) {
      try {
        // Get project to get GitHub repo
        const { projectService } = await import('../../services/project.service');
        const project = await projectService.getProjectByWorkspace(input.workspacePath);
        
        if (project?.project.githubRepo) {
          log.info('Creating draft pull request after agent work completion', {
            taskId: input.taskId,
            issueNumber: task.githubIssueNumber,
            agentType: agentType,
          });

          prInfo = await createDraftPullRequestActivity(
            project.project.githubRepo,
            task.githubIssueNumber,
            agentWorkspacePath,
            {
              title: `[Draft] ${agentType} - ${task.title}`,
              body: `This PR addresses issue #${task.githubIssueNumber}.\n\n**Agent:** ${agentName} (${agentType})\n**Task:** ${task.title}\n\n**Note:** This is a draft PR created automatically. Please review and mark as ready when appropriate.`,
            }
          );

          if (prInfo) {
            log.info('Draft pull request created', {
              taskId: input.taskId,
              prNumber: prInfo.number,
              prUrl: prInfo.url,
            });
          } else {
            log.info('No PR created (no changes detected)', { taskId: input.taskId });
          }
        } else {
          log.warn('Cannot create PR: GitHub repo not found', { taskId: input.taskId });
        }
      } catch (prError: any) {
        // Don't fail the workflow if PR creation fails
        log.error('Failed to create draft pull request', {
          taskId: input.taskId,
          error: prError.message,
        });
      }
    } else {
      log.info('Skipping PR creation: Task has no GitHub issue number', { taskId: input.taskId });
    }

    log.info('Agent coordination completed', { taskId: input.taskId, prCreated: !!prInfo });

    return {
      success: true,
      sessionId: task.sessionId || null,
      response,
      prInfo: prInfo || undefined,
    };
  } catch (error: any) {
    log.error('Agent coordination failed', { error: error.message, taskId: input.taskId });
    
    // Update task state to blocked on error
    try {
      await updateTaskStateActivity(input.workspacePath, input.taskId, 'blocked');
    } catch {
      // Ignore update errors
    }

    return {
      success: false,
      sessionId: null,
      error: error.message,
    };
  }
}
