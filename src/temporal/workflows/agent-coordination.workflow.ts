/**
 * Agent Coordination Workflow
 * Coordinates multiple agents working on related tasks
 */

import { proxyActivities, log, startChild, ParentClosePolicy } from '@temporalio/workflow';
import type { Task } from '../../database/repositories/task.repository.js';
import type * as agentActivities from '../activities/agent.activities.js';
import type * as taskActivities from '../activities/task.activities.js';
import type * as fileActivities from '../activities/file.activities.js';
import type * as agentWorkspaceActivities from '../activities/agent-workspace.activities.js';
import type * as githubActivities from '../activities/github.activities.js';
import type * as errorTrackingActivities from '../activities/error-tracking.activities.js';
import type * as contextPackActivities from '../activities/context-pack.activities.js';
import type * as todoActivities from '../activities/todo.activities.js';
import type * as subagentActivities from '../activities/subagent.activities.js';
import type * as skillActivities from '../activities/skill.activities.js';
import type * as sessionActivities from '../activities/session.activities.js';
import type * as learningActivities from '../activities/learning.activities.js';
import type * as buildActivities from '../activities/build.activities.js';
import { subagentOrchestrationWorkflow } from './subagent.workflow.js';
import { todoLoopWorkflow, type TodoLoopWorkflowInput } from './todo-loop.workflow.js';

const DEFAULT_AGENT_ACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_AGENT_PROCESS_TIMEOUT_MS = 10 * 60 * 1000;

function resolveTimeoutMs(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function formatTimeoutMs(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  return seconds % 60 === 0 ? `${seconds / 60} minutes` : `${seconds} seconds`;
}

const {
  getTaskActivity,
  assignTaskActivity,
  updateTaskStateActivity,
} = proxyActivities<typeof taskActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 1, // No retry - fail fast
  },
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
  retry: { maximumAttempts: 1 },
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

const {
  trackErrorActivity,
} = proxyActivities<typeof errorTrackingActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  buildContextPackActivity,
} = proxyActivities<typeof contextPackActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  createTodosFromPlanActivity,
  getPendingTodosActivity,
  checkTodosCompletionActivity,
  getTodosByTaskActivity,
} = proxyActivities<typeof todoActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  createSubagentsActivity,
} = proxyActivities<typeof subagentActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  applySkillsToPromptActivity,
} = proxyActivities<typeof skillActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  getOrCreateSessionIdActivity,
  connectSessionToIssueActivity,
} = proxyActivities<typeof sessionActivities>({
  startToCloseTimeout: '1 minute',
  retry: { maximumAttempts: 2 },
});

const {
  recordCompletedTaskForLearningActivity,
  captureTaskKnowledgeActivity,
  buildLearnedContextActivity,
} = proxyActivities<typeof learningActivities>({
  startToCloseTimeout: '2 minutes',
  retry: { maximumAttempts: 1 },
});

const {
  runBuildChecksActivity,
} = proxyActivities<typeof buildActivities>({
  startToCloseTimeout: '12 minutes',
  retry: { maximumAttempts: 1 },
});

function truncateText(text: string | null | undefined, max = 220): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

/**
 * Extract error type from error object
 */
/**
 * Extract error type from error object
 */
function extractErrorType(error: any): string {
  if (!error) return 'unknown';
  
  const message = (error.message || String(error)).toLowerCase();
  
  // Common error patterns
  if (message.includes('import') || message.includes('require') || message.includes('module')) {
    return 'import-error';
  }
  if (message.includes('syntax') || message.includes('parse')) {
    return 'syntax-error';
  }
  if (message.includes('type') || message.includes('TypeError')) {
    return 'type-error';
  }
  if (message.includes('permission') || message.includes('access') || message.includes('denied')) {
    return 'permission-error';
  }
  if (message.includes('not found') || message.includes('missing') || message.includes('does not exist')) {
    return 'not-found-error';
  }
  if (message.includes('timeout') || message.includes('timed out')) {
    return 'timeout-error';
  }
  if (error.name) {
    return error.name.toLowerCase().replace('error', '').trim() || 'unknown';
  }
  
  return 'unknown';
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
  /**
   * Optional command that triggered this workflow (e.g. "/fix").
   * Used for workflow policy overrides (like forcing PR creation).
   */
  triggerCommand?: string;
  agentActivityTimeoutMs?: number;
  agentProcessTimeoutMs?: number;
  /**
   * Subagent configuration
   */
  subagentComplexityThreshold?: number;
  enableSubagents?: boolean;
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

  const agentActivityTimeoutMs = resolveTimeoutMs(
    input.agentActivityTimeoutMs,
    DEFAULT_AGENT_ACTIVITY_TIMEOUT_MS
  );
  const agentProcessTimeoutMs = resolveTimeoutMs(
    input.agentProcessTimeoutMs,
    DEFAULT_AGENT_PROCESS_TIMEOUT_MS
  );
  const {
    matchAgentToTaskActivity,
    getAgentResponseActivity,
    getAgentByTypeActivity,
  } = proxyActivities<typeof agentActivities>({
    startToCloseTimeout: agentActivityTimeoutMs,
    retry: {
      maximumAttempts: 2,
    },
  });

  log.info('Timeout configuration', {
    agentActivityTimeoutMs,
    agentProcessTimeoutMs,
  });

  let githubRepo: string | null = null;
  let githubIssueNumber: number | null = null;
  let agentName = 'Unknown Agent';
  let agentType = 'unknown';
  let workspaceLabel: string | undefined;
  let agentId: string | null = null;
  let taskForError: Task | null = null;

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
    taskForError = task as Task;

    log.info('📊 Step 2: Analyzing task type', { taskId: input.taskId });
    // Policy override: /fix should always create a PR, so treat it as "long".
    const forceLongTask = input.triggerCommand === '/fix';
    const isShortTask = forceLongTask ? false : determineIsShortTask(task as Task);
    const planLines = buildPlanLines(task as Task, isShortTask);
    log.info('✅ Task classified', { 
      taskId: input.taskId, 
      isShortTask,
      triggerCommand: input.triggerCommand || null,
      forceLongTask,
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
    agentId = matchResult.agentId || matchResult.agent?.id || null;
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

    // Check if task should use subagents
    log.info('🤖 Step 5.5: Checking if task should use subagents', { taskId: input.taskId });
    const complexityThreshold = input.subagentComplexityThreshold ?? 5;
    const enableSubagents = input.enableSubagents ?? false; // Default: disabled - only main agent runs
    
    const subagentConfig = await createSubagentsActivity({
      workspacePath: input.workspacePath,
      task: task as Task,
      complexityThreshold,
    });

    const shouldUseSubagents = subagentConfig.shouldUseSubagents && 
                               subagentConfig.subagentConfigs.length > 0 &&
                               enableSubagents;

    if (shouldUseSubagents) {
      log.info('✅ Task will use subagents', {
        taskId: input.taskId,
        subagentCount: subagentConfig.subagentConfigs.length,
        subagentNames: subagentConfig.subagentConfigs.map((c) => c.name),
      });
    } else {
      log.info('ℹ️  Task will not use subagents', {
        taskId: input.taskId,
        reason: !subagentConfig.shouldUseSubagents 
          ? 'complexity below threshold' 
          : subagentConfig.subagentConfigs.length === 0
          ? 'no subagent configs created'
          : 'subagents disabled',
      });
    }

    // Build a compact, ranked context pack (prevents prompt bloat)
    log.info('📦 Step 6: Building ranked context pack', {
      taskId: input.taskId,
      agentId: agentId,
      agentType: matchResult.agent?.type || 'unknown',
    });

    const basePrompt =
      typeof input.prompt === 'string' && input.prompt.trim().length > 0
        ? input.prompt
        : `Task: ${(task as Task).title}\n\n${(task as Task).description || ''}`;

    const contextPackResult = await buildContextPackActivity({
      workspacePath: input.workspacePath,
      taskId: input.taskId,
      agentId: agentId,
      agentType: matchResult.agent?.type || undefined,
      agentName: matchResult.agent?.name || undefined,
      basePrompt,
    });

    let enhancedPrompt = contextPackResult.prompt;
    log.info('✅ Context pack built', {
      taskId: input.taskId,
      promptLength: enhancedPrompt.length,
      selectedKnowledgeCount: Array.isArray(contextPackResult.pack?.selectedKnowledgeEntryIds)
        ? contextPackResult.pack.selectedKnowledgeEntryIds.length
        : undefined,
    });

    // Apply skills to prompt
    log.info('🎯 Step 6.5: Applying skills to prompt', { taskId: input.taskId });
    try {
      enhancedPrompt = await applySkillsToPromptActivity(
        input.workspacePath,
        enhancedPrompt,
        task as Task
      );
      log.info('✅ Skills applied to prompt', { taskId: input.taskId });
    } catch (error: any) {
      log.warn('⚠️  Failed to apply skills, continuing without them', {
        taskId: input.taskId,
        error: error.message,
      });
    }

    // Step 6.6: Inject learned context from knowledge base and learning loop
    log.info('📚 Step 6.6: Injecting learned context', { taskId: input.taskId });
    try {
      const learnedContext = await buildLearnedContextActivity(
        input.workspacePath,
        task.projectId || input.workspacePath,
        task.title,
        task.description || undefined
      );
      if (learnedContext.contextBlock) {
        enhancedPrompt = `${learnedContext.contextBlock}\n${enhancedPrompt}`;
        log.info('✅ Learned context injected', {
          taskId: input.taskId,
          rulesIncluded: learnedContext.rulesIncluded,
          skillsIncluded: learnedContext.skillsIncluded,
          knowledgeIncluded: learnedContext.knowledgeIncluded,
        });
      } else {
        log.info('ℹ️  No learned context available yet', { taskId: input.taskId });
      }
    } catch (contextError: any) {
      log.warn('⚠️ Learned context injection failed (non-fatal)', {
        taskId: input.taskId,
        error: contextError.message,
      });
    }

    // Load or create todos for this task
    log.info('📋 Step 6.5: Loading todos for task', { taskId: input.taskId });
    let todosInfo = '';
    try {
      // First, check if todos already exist
      const existingTodos = await getPendingTodosActivity(input.workspacePath, input.taskId);
      
      if (existingTodos.length === 0) {
        // No todos exist, try to create from plan if we have one
        // For now, we'll just note that todos can be created via MCP
        log.info('ℹ️  No existing todos found, agent can create via MCP', { taskId: input.taskId });
        todosInfo = '\n\n=== TODOS ===\nNo todos defined yet. You can create todos using the MCP todo server as you identify work items.';
      } else {
        // Todos exist, include them in prompt
        const todosList = existingTodos
          .map((todo, idx) => {
            const priorityEmoji = {
              critical: '🔴',
              high: '🟠',
              medium: '🟡',
              low: '🟢',
            }[todo.priority] || '⚪';
            return `${idx + 1}. ${priorityEmoji} **${todo.title}** (${todo.priority} priority)`;
          })
          .join('\n');
        
        todosInfo = `\n\n=== TODOS (${existingTodos.length} pending) ===\n${todosList}\n\nWork on these todos. Use the MCP todo server to update their status as you progress.`;
        log.info(`✅ Loaded ${existingTodos.length} existing todos`, { 
          taskId: input.taskId,
          todoCount: existingTodos.length 
        });
      }
    } catch (error: any) {
      log.warn('⚠️  Failed to load todos, continuing without them', {
        taskId: input.taskId,
        error: error.message,
      });
      todosInfo = '\n\n=== TODOS ===\nYou can create and manage todos using the MCP todo server.';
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
    enhancedPrompt = `${enhancedPrompt}${todosInfo}\n\n=== WORKFLOW RULES ===\n${workflowGuidance.join('\n')}`;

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

    // Add workspace instructions to prompt — only expose the agent workspace path.
    // The project workspace path is passed programmatically via options.projectWorkspacePath
    // and must NOT appear in the prompt to prevent the agent from editing files in the main repo.
    const workspaceInstructions = `\n\n=== CRITICAL: WORKSPACE RULES ===

**Your workspace: \`${agentWorkspacePath}\`**

⛔ STRICT RULE: You MUST ONLY read, write, create, delete, or modify files inside this workspace path.
⛔ NEVER use \`cd\` to navigate outside this workspace.
⛔ NEVER use absolute paths pointing outside this workspace to edit files.
⛔ NEVER modify files in any parent directory or sibling directory of this workspace.
⛔ If you discover a path that is outside \`${agentWorkspacePath}\`, do NOT edit files there.

All your work happens here:
- File operations (read, write, create, delete)
- Terminal commands (git, npm, build, test, etc.)
- Code changes and implementations
- Running scripts and tools

Your current working directory is already set to this path. Do not \`cd\` out of it.

**Database/MCP operations:** The MCP todo server is pre-configured to use the correct database automatically. You do NOT need a separate path for database operations — just use the MCP tools normally.`;

    enhancedPrompt = `${enhancedPrompt}${workspaceInstructions}`;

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

    // Get or create session before agent chat when issue context exists (for Cursor chat resume)
    let resumeSessionId: string | undefined = task.sessionId || undefined;
    if (githubRepo && githubIssueNumber) {
      try {
        const sessionInfo = await getOrCreateSessionIdActivity(githubRepo, githubIssueNumber);
        resumeSessionId = sessionInfo.sessionId;
        log.info('✅ Session resolved before agent chat', {
          taskId: input.taskId,
          sessionId: resumeSessionId,
          isNew: sessionInfo.isNew,
        });
      } catch (sessionError: any) {
        log.warn('⚠️ Session get-or-create failed, continuing without resume', {
          taskId: input.taskId,
          error: sessionError?.message,
        });
      }
    }

    // Execute agent in its own isolated workspace
    log.info('🚀 Step 8: Starting agent execution', {
      taskId: input.taskId,
      agentId: agentId,
      agentName: agentName,
      agentType: agentType,
      workspacePath: agentWorkspacePath,
      isShortTask,
      timeout: formatTimeoutMs(agentProcessTimeoutMs),
      usingSubagents: shouldUseSubagents,
    });
    log.info('⏳ Agent is now running...', { 
      taskId: input.taskId,
      status: 'EXECUTING',
      startTime: new Date().toISOString(),
    });
    
    let response: string;
    if (shouldUseSubagents) {
      // Use subagent orchestration workflow
      log.info('🔄 Executing with subagent orchestration', {
        taskId: input.taskId,
        subagentCount: subagentConfig.subagentConfigs.length,
      });
      
      const subagentResult = await subagentOrchestrationWorkflow({
        workspacePath: agentWorkspacePath,
        task: task as Task,
        basePrompt: enhancedPrompt,
        complexityThreshold: input.subagentComplexityThreshold ?? 5,
        projectWorkspacePath: input.workspacePath, // Pass project workspace for database operations
      });

      if (subagentResult.success) {
        response = subagentResult.mergedOutput;
        log.info('✅ Subagent orchestration completed', {
          taskId: input.taskId,
          mainOutputLength: subagentResult.mainAgentOutput.length,
          subagentResultsCount: subagentResult.subagentResults.length,
        });
      } else {
        // Fallback to regular execution if subagent workflow fails
        log.warn('⚠️  Subagent orchestration failed, falling back to regular execution', {
          taskId: input.taskId,
          error: subagentResult.error,
        });
        const fallbackResult = await getAgentResponseActivity(enhancedPrompt, agentWorkspacePath, {
          resumeSessionId,
          timeout: agentProcessTimeoutMs,
          taskId: input.taskId,
          projectWorkspacePath: input.workspacePath,
        });
        response = typeof fallbackResult === 'string' ? fallbackResult : fallbackResult.text;
      }
    } else {
      // Regular agent execution
      const agentResult = await getAgentResponseActivity(enhancedPrompt, agentWorkspacePath, {
        resumeSessionId,
        timeout: agentProcessTimeoutMs,
        taskId: input.taskId,
        projectWorkspacePath: input.workspacePath,
      });
      response = typeof agentResult === 'string' ? agentResult : agentResult.text;
    }

    log.info('✅ Agent execution completed', {
      taskId: input.taskId,
      agentId: agentId,
      responseLength: response?.length || 0,
      status: 'COMPLETED',
      endTime: new Date().toISOString(),
    });

    // Connect session to issue after agent when we have session and issue context
    if (resumeSessionId && githubRepo && githubIssueNumber) {
      try {
        await connectSessionToIssueActivity(githubRepo, githubIssueNumber, resumeSessionId, agentWorkspacePath);
        log.info('✅ Session connected to issue after agent', { taskId: input.taskId, sessionId: resumeSessionId });
      } catch (connectError: any) {
        log.warn('⚠️ Connect session to issue failed', {
          taskId: input.taskId,
          error: connectError?.message,
        });
      }
    }

    // Check todo completion status
    log.info('📋 Step 9: Checking todo completion status', { taskId: input.taskId });
    let allTodosCompleted = false;
    let totalTodosCount = 0;
    try {
      // Get all todos to check if any exist
      const allTodos = await getTodosByTaskActivity(input.workspacePath, input.taskId);
      totalTodosCount = allTodos.length;
      
      if (totalTodosCount === 0) {
        // No todos exist - consider it completed
        allTodosCompleted = true;
        log.info('✅ No todos found for task, considering completed', {
          taskId: input.taskId,
        });
      } else {
        // Check if all existing todos are completed
        allTodosCompleted = await checkTodosCompletionActivity(input.workspacePath, input.taskId);
        log.info('✅ Todo completion check done', {
          taskId: input.taskId,
          allTodosCompleted,
          totalTodos: totalTodosCount,
          completedCount: allTodos.filter(t => t.status === 'completed').length,
        });
      }
    } catch (error: any) {
      log.warn('⚠️  Failed to check todo completion, continuing', {
        taskId: input.taskId,
        error: error.message,
      });
      // On error, assume not completed to be safe
      allTodosCompleted = false;
    }

    // Update task state based on todo completion
    // If todos exist and are all completed, move to testing
    // If no todos exist, also move to testing (agent completed the task)
    log.info('🔄 Step 10: Updating task state', { 
      taskId: input.taskId,
      allTodosCompleted,
      totalTodos: totalTodosCount,
    });
    
    if (allTodosCompleted) {
      // All todos completed or no todos - move to testing
      await updateTaskStateActivity(input.workspacePath, input.taskId, 'testing');
      log.info('✅ Task state updated to TESTING', { 
        taskId: input.taskId,
        reason: totalTodosCount === 0 ? 'No todos defined' : 'All todos completed',
        totalTodos: totalTodosCount,
      });
    } else {
      // Todos exist but not all completed - keep in progress
      const pendingTodos = await getPendingTodosActivity(input.workspacePath, input.taskId);
      log.info('⏳ Task has incomplete todos, keeping state as IN_PROGRESS', { 
        taskId: input.taskId,
        pendingCount: pendingTodos.length,
        totalTodos: totalTodosCount,
      });
    }

    // Step 10b: Learning loop — record task pattern and capture knowledge (non-fatal)
    try {
      log.info('🧠 Step 10b: Recording task for learning loop');
      await recordCompletedTaskForLearningActivity(input.workspacePath, {
        id: input.taskId,
        title: task.title,
        description: task.description || undefined,
        filesToModify: task.filesToModify || undefined,
        projectId: task.projectId || input.workspacePath,
      });

      // Capture knowledge from agent response
      if (response) {
        await captureTaskKnowledgeActivity(
          input.workspacePath,
          { id: input.taskId, title: task.title, projectId: task.projectId || input.workspacePath },
          typeof response === 'string' ? response : String(response),
          task.filesToModify || []
        );
      }
    } catch (learningError: unknown) {
      const msg = learningError instanceof Error ? learningError.message : String(learningError);
      log.warn('⚠️ Learning loop recording failed (non-fatal)', { error: msg });
    }

    // Step 10c: Run build+test verification after agent completes work
    log.info('🧪 Step 10c: Running post-agent build and test verification', { taskId: input.taskId });
    let postAgentTestResult: { ran: boolean; buildPassed?: boolean; testsPassed?: boolean } = { ran: false };
    try {
      const buildCheckResult = await runBuildChecksActivity({
        workspacePath: agentWorkspacePath,
        mode: 'tests-full',
        timeoutMs: 10 * 60 * 1000,
      });
      const buildStep = buildCheckResult.steps.find((s) => s.label === 'yarn build');
      const testStep = buildCheckResult.steps.find((s) => s.label === 'yarn test');
      postAgentTestResult = {
        ran: true,
        buildPassed: buildStep?.ok,
        testsPassed: testStep ? testStep.ok : undefined,
      };
      log.info('✅ Post-agent verification completed', {
        taskId: input.taskId,
        buildPassed: postAgentTestResult.buildPassed,
        testsPassed: postAgentTestResult.testsPassed,
      });
    } catch (testError: any) {
      log.warn('⚠️ Post-agent verification failed (non-fatal)', {
        taskId: input.taskId,
        error: testError.message,
      });
      postAgentTestResult = { ran: false };
    }

    // Prepare todo status for PR body
    let todoStatusForPR: { total: number; completed: number; pending: number } | undefined;
    try {
      const allTodosForPR = await getTodosByTaskActivity(input.workspacePath, input.taskId);
      if (allTodosForPR.length > 0) {
        const completedCount = allTodosForPR.filter((t) => t.status === 'completed').length;
        todoStatusForPR = {
          total: allTodosForPR.length,
          completed: completedCount,
          pending: allTodosForPR.length - completedCount,
        };
      }
    } catch {
      // non-fatal
    }

    // Create or update draft pull request after agent completes work.
    log.info('🔀 Step 11: Checking PR creation requirements', { 
      taskId: input.taskId,
      isShortTask,
      hasGitHubIssue: !!task.githubIssueNumber,
      triggerCommand: input.triggerCommand || null,
    });
    let prInfo: { number: number; url: string; title: string } | null = null;
    const shouldCreateOrUpdatePR = !!task.githubIssueNumber && (!isShortTask || input.triggerCommand === '/continue');
    if (shouldCreateOrUpdatePR) {
      try {
        log.info('📝 PR creation conditions met, proceeding...', {
          taskId: input.taskId,
          isShortTask,
          githubIssueNumber: task.githubIssueNumber,
          triggerCommand: input.triggerCommand || null,
        });
        
        // Get repo via Activity (workflow-safe)
        const repo = await getProjectRepoActivity(input.workspacePath);

        if (repo) {
          log.info('🔨 Creating draft pull request with rich context', {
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
              triggerCommand: input.triggerCommand,
              issueContext: {
                number: task.githubIssueNumber,
                title: task.title,
                body: task.description || undefined,
              },
              agentContext: {
                name: agentName,
                type: agentType,
                responseSummary: typeof response === 'string' ? response : undefined,
              },
              testResult: postAgentTestResult,
              todoStatus: todoStatusForPR,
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
      const reason = !task.githubIssueNumber ? 'no_github_issue_number' : 'short_task_commit_only';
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

    // Start todo loop workflow after PR creation (if PR was created and todos exist)
    // This ensures we have the correct agent workspace path
    if (prInfo) {
      log.info('🔄 Step 12: Starting todo loop workflow after PR creation', {
        taskId: input.taskId,
        prNumber: prInfo.number,
        agentWorkspacePath,
        projectWorkspacePath: input.workspacePath,
      });

      try {
        // Check if there are any todos for this task
        const todos = await getTodosByTaskActivity(input.workspacePath, input.taskId);
        
        if (todos.length > 0) {
          const todoLoopWorkflowId = `todo-loop-${input.taskId}-${Date.now()}`;
          
          log.info('📋 Starting todo loop workflow', {
            taskId: input.taskId,
            todoCount: todos.length,
            workflowId: todoLoopWorkflowId,
            agentWorkspacePath,
            projectWorkspacePath: input.workspacePath,
          });

          // Start todo loop workflow as a child workflow (non-blocking).
          // parentClosePolicy: ABANDON so the child keeps running after this workflow completes.
          // Pass agent workspace so todo loop works in the same workspace instead of creating a new one.
          await startChild(todoLoopWorkflow, {
            workflowId: todoLoopWorkflowId,
            parentClosePolicy: ParentClosePolicy.ABANDON,
            args: [
              {
                workspacePath: input.workspacePath,
                taskId: input.taskId,
                agentWorkspacePath: agentWorkspacePath ?? undefined,
                resumeSessionId: resumeSessionId ?? undefined,
                maxIterations: 50,
                checkIntervalMs: 5000,
              } as TodoLoopWorkflowInput,
            ],
          });

          log.info('✅ Todo loop workflow started successfully', {
            taskId: input.taskId,
            workflowId: todoLoopWorkflowId,
            todoCount: todos.length,
          });
        } else {
          log.info('ℹ️  Skipping todo loop workflow: No todos found', {
            taskId: input.taskId,
          });
        }
      } catch (todoLoopError: any) {
        // Don't fail the workflow if todo loop start fails
        log.warn('⚠️  Failed to start todo loop workflow, continuing', {
          taskId: input.taskId,
          error: todoLoopError.message,
        });
      }
    } else {
      log.info('ℹ️  Skipping todo loop workflow: No PR created', {
        taskId: input.taskId,
        reason: 'PR not created, todo loop will be started from webhook if needed',
      });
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
      sessionId: resumeSessionId ?? task.sessionId ?? null,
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
    
    // Track the error for future prevention
    try {
      // Try to get task info for error context
      let taskInfo: any = null;
      try {
        taskInfo = await getTaskActivity(input.workspacePath, input.taskId);
      } catch {
        // Ignore if we can't get task
      }
      
      await trackErrorActivity(input.workspacePath, {
        agentId: agentId || 'unknown',
        taskId: input.taskId,
        errorType: extractErrorType(error),
        errorMessage: error.message || String(error),
        errorContext: {
          taskTitle: taskInfo?.title || taskForError?.title,
          taskDescription: taskInfo?.description || taskForError?.description,
          files: [
            ...((taskInfo?.filesToModify || taskForError?.filesToModify || []) as string[]),
            ...((taskInfo?.filesToRead || taskForError?.filesToRead || []) as string[]),
          ],
          agentType: agentType || 'unknown',
          workflowStep: 'agent-execution',
        },
        resolution: undefined, // Can be added later if error is resolved
      });
      log.info('✅ Error tracked for future prevention', { taskId: input.taskId });
    } catch (trackError: any) {
      log.warn('⚠️ Failed to track error', {
        taskId: input.taskId,
        error: trackError.message,
      });
    }
    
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
