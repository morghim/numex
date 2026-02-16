/**
 * Agent Coordination Workflow
 * Coordinates multiple agents working on related tasks.
 * Sections: activity proxies → constants/helpers → comment builders → public API → main workflow.
 */

// ─── Imports and types ─────────────────────────────────────────────────────
import { proxyActivities, log, startChild, ParentClosePolicy } from '@temporalio/workflow';
import type { Task } from '../../database/repositories/task.repository.js';
import type * as agentActivities from '../activities/agent.activities.js';
import type * as taskActivities from '../activities/task.activities.js';
import type * as agentWorkspaceActivities from '../activities/agent-workspace.activities.js';
import type * as githubActivities from '../activities/github.activities.js';
import type * as errorTrackingActivities from '../activities/error-tracking.activities.js';
import type * as contextPackActivities from '../activities/context-pack.activities.js';
import type * as todoActivities from '../activities/todo.activities.js';
import type * as subagentActivities from '../activities/subagent.activities.js';
import type * as skillActivities from '../activities/skill.activities.js';
import type * as decisionActivities from '../activities/decision.activities.js';
import type { EvaluateDecisionOutput } from '../activities/decision.activities.js';
import type * as sessionActivities from '../activities/session.activities.js';
import type * as learningActivities from '../activities/learning.activities.js';
import type * as buildActivities from '../activities/build.activities.js';
import type * as kpiActivities from '../activities/kpi.activities.js';
import type * as experienceActivities from '../activities/experience.activities.js';
import { subagentOrchestrationWorkflow } from './subagent.workflow.js';
import { todoLoopWorkflow, type TodoLoopWorkflowInput } from './todo-loop.workflow.js';
import { workflowOptions } from './workflow-options.js';

// ─── Activity proxies (workflow-safe; use workflowOptions for presets) ───────
const DEFAULT_AGENT_ACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_AGENT_PROCESS_TIMEOUT_MS = 10 * 60 * 1000;

// ─── Constants and pure helpers (deterministic, no I/O) ────────────────────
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
} = proxyActivities<typeof taskActivities>({ ...workflowOptions.short1mNoRetry });

const {
  createAgentWorkspaceActivity,
  getAgentWorkspaceActivity,
} = proxyActivities<typeof agentWorkspaceActivities>({ ...workflowOptions.medium5mRetry1 });

const {
  createDraftPullRequestActivity,
  createIssueCommentActivity,
  getProjectRepoActivity,
  commitAndPushTodoChangesActivity,
} = proxyActivities<typeof githubActivities>({ ...workflowOptions.medium5mRetry2 });

const {
  trackErrorActivity,
} = proxyActivities<typeof errorTrackingActivities>({ ...workflowOptions.short1mRetry2 });

const {
  buildContextPackActivity,
} = proxyActivities<typeof contextPackActivities>({ ...workflowOptions.medium2mRetry2 });

const {
  getPendingTodosActivity,
  checkTodosCompletionActivity,
  getTodosByTaskActivity,
} = proxyActivities<typeof todoActivities>({ ...workflowOptions.short1mRetry2 });

const {
  createSubagentsActivity,
} = proxyActivities<typeof subagentActivities>({ ...workflowOptions.medium2mRetry2 });

const {
  matchSkillsToTaskActivity,
  applySkillsToPromptActivity,
} = proxyActivities<typeof skillActivities>({ ...workflowOptions.medium2mRetry2 });

const {
  evaluateDecisionActivity,
} = proxyActivities<typeof decisionActivities>({ ...workflowOptions.medium2mRetry2 });

const {
  getOrCreateSessionIdActivity,
  connectSessionToIssueActivity,
} = proxyActivities<typeof sessionActivities>({ ...workflowOptions.short1mRetry2 });

const {
  recordCompletedTaskForLearningActivity,
  captureTaskKnowledgeActivity,
  buildLearnedContextActivity,
} = proxyActivities<typeof learningActivities>({ ...workflowOptions.medium2mRetry1 });

const {
  runBuildChecksActivity,
} = proxyActivities<typeof buildActivities>({ ...workflowOptions.long12mRetry1 });

const {
  recordTaskOutcomeKpiActivity,
  recordSuggestionKpiActivity,
} = proxyActivities<typeof kpiActivities>({ ...workflowOptions.short1mNoRetry });

const {
  captureExperienceActivity,
} = proxyActivities<typeof experienceActivities>({ ...workflowOptions.medium2mRetry1 });

/** Agent match only; getAgentResponse is created inside workflow with dynamic timeout. */
const { matchAgentToTaskActivity } = proxyActivities<typeof agentActivities>({
  ...workflowOptions.medium2mRetry2,
});

// ─── Comment builders (deterministic strings for GitHub / prompts) ─────────
function truncateText(text: string | null | undefined, max = 220): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

/**
 * Extract error type from error object
 */
function extractErrorType(error: unknown): string {
  if (!error) return 'unknown';
  
  const message = ((error as Error).message || String(error)).toLowerCase();
  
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
  if ((error as Error).name) {
    return (error as Error).name.toLowerCase().replace('error', '').trim() || 'unknown';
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

/** Build workflow rules lines for the agent prompt (deterministic). */
function buildWorkflowGuidanceLines(
  isShortTask: boolean,
  githubIssueNumber: number | null,
  decisionResult: EvaluateDecisionOutput | null
): string[] {
  const lines: string[] = [
    'Use conventional commits with clear scope and small, reviewable changes.',
    isShortTask
      ? 'This is a short task: implement the plan and commit directly without creating a PR.'
      : 'This is a longer/complex task: create a draft PR after the first commit and continue pushing small commits linked to the issue.',
  ];
  if (githubIssueNumber) {
    lines.push(`Reference issue #${githubIssueNumber} in commits and PR title/body.`);
  }
  if (decisionResult) {
    const d = decisionResult.decision;
    const score = d.score ?? 0;
    const confidence = d.confidence ?? 0;
    const risk = d.scoreBreakdown?.risk ?? 0;
    const routing = d.routing ?? [];
    const requiresEscalation = d.requiresEscalation ?? false;
    lines.push(
      `Decision policy score: ${score.toFixed(2)} | confidence: ${confidence.toFixed(2)} | risk: ${risk.toFixed(2)}.`
    );
    lines.push(`Model routing: ${routing.map((r) => `${r.stage}:${r.model}`).join(', ')}.`);
    if (requiresEscalation) {
      lines.push(
        `Escalation required (${d.escalationReason || 'policy-gate'}): run explicit critic/reviewer checkpoint before finalizing.`
      );
    } else {
      lines.push('Autonomy allowed by policy gate: continue without mandatory human checkpoint.');
    }
    const s = decisionResult.suggestions;
    const preExecution = s?.preExecution ?? [];
    const duringExecution = s?.duringExecution ?? [];
    const postExecution = s?.postExecution ?? [];
    lines.push(`Pre-execution suggestion: ${preExecution.join(' ')}`);
    lines.push(`During-execution suggestion: ${duringExecution.join(' ')}`);
    lines.push(`Post-execution suggestion: ${postExecution.join(' ')}`);
  }
  return lines;
}

/** Build workspace rules block for the agent prompt (deterministic). */
function buildWorkspaceInstructions(agentWorkspacePath: string): string {
  return `\n\n=== CRITICAL: WORKSPACE RULES ===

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
}

/** Format todos for injection into the agent prompt (deterministic). */
function formatTodosForPrompt(
  pendingTodos: Array<{ title: string; priority: string }>
): string {
  if (pendingTodos.length === 0) {
    return '\n\n=== TODOS ===\nNo todos defined yet. You can create todos using the MCP todo server as you identify work items.';
  }
  const priorityEmoji: Record<string, string> = {
    critical: '🔴',
    high: '🟠',
    medium: '🟡',
    low: '🟢',
  };
  const todosList = pendingTodos
    .map((todo, idx) => {
      const emoji = priorityEmoji[todo.priority] || '⚪';
      return `${idx + 1}. ${emoji} **${todo.title}** (${todo.priority} priority)`;
    })
    .join('\n');
  return `\n\n=== TODOS (${pendingTodos.length} pending) ===\n${todosList}\n\nWork on these todos. Use the MCP todo server to update their status as you progress.`;
}

// ─── Public API types ──────────────────────────────────────────────────────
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

// ─── Main workflow ────────────────────────────────────────────────────────
/**
 * Agent coordination workflow: assigns task to agent, creates workspace, executes, and updates.
 */
export async function agentCoordinationWorkflow(
  input: AgentCoordinationInput
): Promise<AgentCoordinationOutput> {
  const workflowStartMs = Date.now();
  log.info('Starting agent coordination workflow', {
    taskId: input.taskId,
    inputWorkspacePath: input.workspacePath,
    triggerCommand: input.triggerCommand || null,
  });

  const agentActivityTimeoutMs = resolveTimeoutMs(
    input.agentActivityTimeoutMs,
    DEFAULT_AGENT_ACTIVITY_TIMEOUT_MS
  );
  const agentProcessTimeoutMs = resolveTimeoutMs(
    input.agentProcessTimeoutMs,
    DEFAULT_AGENT_PROCESS_TIMEOUT_MS
  );
  // Long-lived agent execution — configurable timeout (match is at top level with workflowOptions)
  const { getAgentResponseActivity } = proxyActivities<typeof agentActivities>({
    startToCloseTimeout: agentActivityTimeoutMs,
    retry: { maximumAttempts: 2 },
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
  let retrievalEventId: string | undefined;

  try {
    // ─── Step 1–2: Load task, classify, preload GitHub ─────────────────────
    log.info('📋 Step 1: Getting task details', { taskId: input.taskId });
    const taskRaw = await getTaskActivity(input.workspacePath, input.taskId);
    if (!taskRaw) {
      log.error('❌ Task not found', { taskId: input.taskId });
      return {
        success: false,
        sessionId: null,
        error: 'Task not found',
      };
    }
    const task: Task = taskRaw as Task;
    log.info('✅ Task loaded', { 
      taskId: input.taskId, 
      title: task.title, 
      state: task.state 
    });
    taskForError = task;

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
      } catch (repoError: unknown) {
        log.warn('Could not load GitHub repo for task', {
          taskId: input.taskId,
          error: (repoError as Error)?.message,
        });
      }
    }

    // ─── Step 3–4: Match agent, evaluate decision, assign task ─────────────
    log.info('🤖 Step 3: Matching agent to task', { taskId: input.taskId });
    const matchResult = await matchAgentToTaskActivity(input.workspacePath, task) as { agentId?: string; agent?: { id?: string; name?: string; type?: string }; reason?: string; score?: number };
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

    // Evaluate policy decision (agent/skills/model routing + confidence gating)
    log.info('🧭 Step 3b: Evaluating policy decision', { taskId: input.taskId });
    let decisionResult: Awaited<ReturnType<typeof evaluateDecisionActivity>> | null = null;
    try {
      let skillMatches:
        | Awaited<ReturnType<typeof matchSkillsToTaskActivity>>['matchedSkills']
        | undefined;
      try {
        const matched = await matchSkillsToTaskActivity({
          workspacePath: input.workspacePath,
          task: task as Task,
        });
        skillMatches = matched.matchedSkills;
      } catch (skillMatchError: unknown) {
        log.warn('⚠️ Skill matching for decision failed (non-fatal)', {
          taskId: input.taskId,
          error: (skillMatchError as Error)?.message,
        });
      }

      decisionResult = await evaluateDecisionActivity({
        workspacePath: input.workspacePath,
        task: task as Task,
        candidateAgentId: agentId,
        candidateAgentScore: matchResult.score,
        skillMatches,
      });

      log.info('✅ Policy decision evaluated', {
        taskId: input.taskId,
        score: decisionResult.decision.score,
        confidence: decisionResult.decision.confidence,
        risk: decisionResult.decision.scoreBreakdown.risk,
        requiresEscalation: decisionResult.decision.requiresEscalation,
        traceId: decisionResult.decision.traceId,
      });

      try {
        await recordSuggestionKpiActivity(input.workspacePath, {
          taskId: input.taskId,
          stage: 'pre',
          suggestion: decisionResult.suggestions.preExecution.join(' '),
          accepted: true,
        });
        await recordSuggestionKpiActivity(input.workspacePath, {
          taskId: input.taskId,
          stage: 'during',
          suggestion: decisionResult.suggestions.duringExecution.join(' '),
          accepted: true,
        });
        await recordSuggestionKpiActivity(input.workspacePath, {
          taskId: input.taskId,
          stage: 'post',
          suggestion: decisionResult.suggestions.postExecution.join(' '),
          accepted: true,
        });
      } catch (kpiSuggestionError: unknown) {
        log.warn('⚠️ Failed to record KPI suggestion events', {
          taskId: input.taskId,
          error: (kpiSuggestionError as Error)?.message,
        });
      }

      try {
        await captureExperienceActivity(input.workspacePath, {
          stage: 'triage',
          taskId: input.taskId,
          agentId: decisionResult.decision.selectedAgentId || undefined,
          input: {
            title: task.title,
            description: task.description,
            filesToModify: task.filesToModify,
            filesToRead: task.filesToRead,
          },
          appliedSkills: decisionResult.decision.selectedSkillIds,
          verification: {
            decisionScore: decisionResult.decision.score,
            scoreBreakdown: decisionResult.decision.scoreBreakdown,
            routing: decisionResult.decision.routing,
            traceId: decisionResult.decision.traceId,
          },
          confidence: decisionResult.decision.confidence,
          outcome: decisionResult.decision.requiresEscalation ? 'escalated' : 'partial',
        });
      } catch (experienceError: unknown) {
        log.warn('⚠️ Failed to capture decision experience (non-fatal)', {
          taskId: input.taskId,
          error: (experienceError as Error)?.message,
        });
      }
    } catch (decisionError: unknown) {
      log.warn('⚠️ Decision policy evaluation failed, continuing with baseline flow', {
        taskId: input.taskId,
        error: (decisionError as Error)?.message,
      });
    }

    // Assign task to agent
    log.info('📌 Step 4: Assigning task to agent', { taskId: input.taskId, agentId });
    await assignTaskActivity(input.workspacePath, input.taskId, agentId);
    log.info('✅ Task assigned to agent', { taskId: input.taskId, agentId });

    // Update task state to in_progress
    log.info('🔄 Step 5: Updating task state to IN_PROGRESS', { taskId: input.taskId });
    await updateTaskStateActivity(input.workspacePath, input.taskId, 'in_progress');
    log.info('✅ Task state updated to IN_PROGRESS', { taskId: input.taskId });

    // ─── Step 5–7: Subagents check, context pack, skills, learned context, todos ─
    log.info('🤖 Step 6: Checking if task should use subagents', { taskId: input.taskId });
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

    const policySuggestsParallel = !!decisionResult &&
      decisionResult.decision.scoreBreakdown.impact >= 0.7 &&
      decisionResult.decision.scoreBreakdown.risk <= 0.7 &&
      subagentConfig.subagentConfigs.length > 0 &&
      enableSubagents;

    const shouldUseSubagentsByPolicy = shouldUseSubagents || policySuggestsParallel;

    if (shouldUseSubagentsByPolicy) {
      log.info('✅ Task will use subagents', {
        taskId: input.taskId,
        subagentCount: subagentConfig.subagentConfigs.length,
        subagentNames: subagentConfig.subagentConfigs.map((c) => c.name),
        reason: shouldUseSubagents ? 'complexity-rule' : 'policy-suggested-parallelism',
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
    log.info('📦 Step 7a: Building ranked context pack', {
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
    const pack = contextPackResult.pack as { retrievalEventId?: string; selectedKnowledgeEntryIds?: string[] } | undefined;
    retrievalEventId = pack?.retrievalEventId;
    log.info('✅ Context pack built', {
      taskId: input.taskId,
      promptLength: enhancedPrompt.length,
      selectedKnowledgeCount: Array.isArray(pack?.selectedKnowledgeEntryIds)
        ? pack.selectedKnowledgeEntryIds.length
        : undefined,
    });

    // Apply skills to prompt
    log.info('🎯 Step 7b: Applying skills to prompt', { taskId: input.taskId });
    try {
      enhancedPrompt = await applySkillsToPromptActivity(
        input.workspacePath,
        enhancedPrompt,
        task as Task
      );
      log.info('✅ Skills applied to prompt', { taskId: input.taskId });
    } catch (error: unknown) {
      log.warn('⚠️  Failed to apply skills, continuing without them', {
        taskId: input.taskId,
        error: (error as Error).message,
      });
    }

    // Step 7c: Inject learned context from knowledge base and learning loop
    log.info('📚 Step 7c: Injecting learned context', { taskId: input.taskId });
    try {
      const learnedContext = await buildLearnedContextActivity(
        input.workspacePath,
        task.projectId || input.workspacePath,
        task.title,
        task.description || undefined,
        {
          taskId: task.id,
          filePaths: [...(task.filesToModify || []), ...(task.filesToRead || [])],
        }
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
    } catch (contextError: unknown) {
      log.warn('⚠️ Learned context injection failed (non-fatal)', {
        taskId: input.taskId,
        error: (contextError as Error).message,
      });
    }

    // Load or create todos for this task
    log.info('📋 Step 7d: Loading todos for task', { taskId: input.taskId });
    let todosInfo = '';
    try {
      // First, check if todos already exist
      const existingTodos = await getPendingTodosActivity(input.workspacePath, input.taskId);
      
      if (existingTodos.length === 0) {
        log.info('ℹ️  No existing todos found, agent can create via MCP', { taskId: input.taskId });
      } else {
        log.info(`✅ Loaded ${existingTodos.length} existing todos`, {
          taskId: input.taskId,
          todoCount: existingTodos.length,
        });
      }
      todosInfo = formatTodosForPrompt(existingTodos);
    } catch (error: unknown) {
      log.warn('⚠️  Failed to load todos, continuing without them', {
        taskId: input.taskId,
        error: (error as Error).message,
      });
      todosInfo = '\n\n=== TODOS ===\nYou can create and manage todos using the MCP todo server.';
    }

    const workflowGuidance = buildWorkflowGuidanceLines(
      isShortTask,
      githubIssueNumber ?? null,
      decisionResult
    );
    enhancedPrompt = `${enhancedPrompt}${todosInfo}\n\n=== WORKFLOW RULES ===\n${workflowGuidance.join('\n')}`;

    // Use agent info from match result (avoids redundant getTaskActivity call)
    agentType = matchResult.agent?.type || 'unknown';
    agentName = matchResult.agent?.name || 'Unknown Agent';

    // ─── Step 8: Get or create agent workspace, safety checks, workspace instructions ─
    log.info('📁 Step 8: Getting or creating agent workspace', { 
      taskId: input.taskId, 
      agentId,
      inputWorkspacePath: input.workspacePath,
    });
    let agentWorkspacePath = await getAgentWorkspaceActivity(
      input.workspacePath,
      agentId,
      input.taskId
    );

    log.info('🔍 Step 8a: getAgentWorkspaceActivity returned', {
      taskId: input.taskId,
      agentWorkspacePath: agentWorkspacePath || 'null (no existing workspace)',
      inputWorkspacePath: input.workspacePath,
    });

    if (!agentWorkspacePath) {
      // Create new agent-specific workspace
      log.info('📦 Creating new agent-specific workspace', {
        agentId: agentId,
        agentType: agentType,
        taskId: input.taskId,
        inputWorkspacePath: input.workspacePath,
      });
      
      agentWorkspacePath = await createAgentWorkspaceActivity(
        input.workspacePath,
        agentId,
        agentType,
        input.taskId,
        task.sessionId || undefined
      );
      
      log.info('✅ Step 8b: Agent workspace created', { 
        agentWorkspacePath,
        inputWorkspacePath: input.workspacePath,
        taskId: input.taskId,
        pathsMatch: agentWorkspacePath === input.workspacePath,
      });
    } else {
      log.info('✅ Step 8b: Using existing agent workspace', { 
        agentWorkspacePath,
        inputWorkspacePath: input.workspacePath,
        taskId: input.taskId,
        pathsMatch: agentWorkspacePath === input.workspacePath,
      });
    }

    // Safety check: agentWorkspacePath must NOT equal the project workspace
    // Also check with path normalization to catch trailing slash differences
    const normalizedAgentPath = agentWorkspacePath.replace(/\/+$/, '');
    const normalizedInputPath = input.workspacePath.replace(/\/+$/, '');
    const pathsAreEqual = normalizedAgentPath === normalizedInputPath;
    
    if (pathsAreEqual) {
      log.error('❌ SAFETY: agentWorkspacePath equals project workspacePath — agent would edit the main repo!', {
        taskId: input.taskId,
        agentWorkspacePath,
        projectWorkspacePath: input.workspacePath,
        normalizedAgentPath,
        normalizedInputPath,
      });
      return {
        success: false,
        sessionId: null,
        error: `SAFETY: agentWorkspacePath (${agentWorkspacePath}) equals project workspacePath (${input.workspacePath}) — refusing to run agent in main repo.`,
      };
    }
    
    // Additional safety: agent workspace must not be a parent of or equal to project workspace
    if (normalizedInputPath.startsWith(normalizedAgentPath) || normalizedAgentPath.startsWith(normalizedInputPath + '/') === false && normalizedAgentPath === normalizedInputPath) {
      log.error('❌ SAFETY: agentWorkspacePath is suspicious (parent/child relationship with project)', {
        taskId: input.taskId,
        agentWorkspacePath,
        projectWorkspacePath: input.workspacePath,
      });
    }

    // Add workspace instructions to prompt — only expose the agent workspace path.
    enhancedPrompt = `${enhancedPrompt}${buildWorkspaceInstructions(agentWorkspacePath)}`;

    workspaceLabel = agentWorkspacePath.split('/').pop() || agentWorkspacePath;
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

    // Get or create session before agent chat when issue context exists (for Cursor chat resume).
    // Session is now scoped to the agent workspace path so different agent types get independent sessions.
    let resumeSessionId: string | undefined = task.sessionId || undefined;
    if (githubRepo && githubIssueNumber) {
      try {
        const sessionInfo = await getOrCreateSessionIdActivity(githubRepo, githubIssueNumber, agentWorkspacePath);
        resumeSessionId = sessionInfo.sessionId;
        log.info('✅ Session resolved before agent chat (workspace-scoped)', {
          taskId: input.taskId,
          sessionId: resumeSessionId,
          isNew: sessionInfo.isNew,
          agentWorkspacePath,
        });
      } catch (sessionError: unknown) {
        log.warn('⚠️ Session get-or-create failed, continuing without resume', {
          taskId: input.taskId,
          error: (sessionError as Error)?.message,
        });
      }
    }

    const codingModel = decisionResult?.decision.routing.find((route) => route.stage === 'coding')?.model;

    // ─── Step 9: Execute agent (or subagent orchestration) ──────────────────
    log.info('🚀 Step 9: Starting agent execution — WORKSPACE PATH CHECK', {
      taskId: input.taskId,
      agentId: agentId,
      agentName: agentName,
      agentType: agentType,
      agentWorkspacePath: agentWorkspacePath,
      inputWorkspacePath: input.workspacePath,
      pathsMatch: agentWorkspacePath === input.workspacePath,
      isShortTask,
      timeout: formatTimeoutMs(agentProcessTimeoutMs),
      usingSubagents: shouldUseSubagentsByPolicy,
    });
    log.info('⏳ Agent is now running...', { 
      taskId: input.taskId,
      status: 'EXECUTING',
      startTime: new Date().toISOString(),
    });
    
    let response: string;
    if (shouldUseSubagentsByPolicy) {
      // Use subagent orchestration workflow
      log.info('🔄 Executing with subagent orchestration', {
        taskId: input.taskId,
        subagentCount: subagentConfig.subagentConfigs.length,
        policyEscalation: decisionResult?.decision.requiresEscalation || false,
      });
      
      const subagentResult = await subagentOrchestrationWorkflow({
        workspacePath: agentWorkspacePath,
        task: task as Task,
        basePrompt: enhancedPrompt,
        complexityThreshold: input.subagentComplexityThreshold ?? 5,
        criticMergeRequired: decisionResult?.decision.requiresEscalation || false,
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
          model: codingModel,
          modelStage: 'coding',
          taskId: input.taskId,
        });
        response = typeof fallbackResult === 'string' ? fallbackResult : fallbackResult.text;
      }
    } else {
      // Regular agent execution
      const agentResult = await getAgentResponseActivity(enhancedPrompt, agentWorkspacePath, {
        resumeSessionId,
        timeout: agentProcessTimeoutMs,
        model: codingModel,
        modelStage: 'coding',
        taskId: input.taskId,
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

    // Connect session to issue after agent when we have session and issue context (workspace-scoped)
    if (resumeSessionId && githubRepo && githubIssueNumber) {
      try {
        await connectSessionToIssueActivity(githubRepo, githubIssueNumber, resumeSessionId, agentWorkspacePath, agentWorkspacePath);
        log.info('✅ Session connected to issue after agent (workspace-scoped)', { taskId: input.taskId, sessionId: resumeSessionId, agentWorkspacePath });
      } catch (connectError: unknown) {
        log.warn('⚠️ Connect session to issue failed', {
          taskId: input.taskId,
          error: (connectError as Error)?.message,
        });
      }
    }

    // ─── Step 10–16: Todo completion, state update, learning, build check, commit, PR, comment, todo loop ─
    log.info('📋 Step 10: Checking todo completion status', { taskId: input.taskId });
    let allTodosCompleted = false;
    let allTodos: Array<{ id: string; title: string; status: string; priority: string }> = [];
    try {
      allTodos = await getTodosByTaskActivity(input.workspacePath, input.taskId);
      
      if (allTodos.length === 0) {
        allTodosCompleted = true;
        log.info('✅ No todos found for task, considering completed', { taskId: input.taskId });
      } else {
        allTodosCompleted = await checkTodosCompletionActivity(input.workspacePath, input.taskId);
        log.info('✅ Todo completion check done', {
          taskId: input.taskId,
          allTodosCompleted,
          totalTodos: allTodos.length,
          completedCount: allTodos.filter(t => t.status === 'completed').length,
        });
      }
    } catch (error: unknown) {
      log.warn('⚠️  Failed to check todo completion, continuing', {
        taskId: input.taskId,
        error: (error as Error).message,
      });
      allTodosCompleted = false;
    }

    // ── Step 11: Update task state ───────────────────────────────────────
    log.info('🔄 Step 11: Updating task state', { 
      taskId: input.taskId,
      allTodosCompleted,
      totalTodos: allTodos.length,
    });
    
    if (allTodosCompleted) {
      await updateTaskStateActivity(input.workspacePath, input.taskId, 'testing');
      log.info('✅ Task state updated to TESTING', { 
        taskId: input.taskId,
        reason: allTodos.length === 0 ? 'No todos defined' : 'All todos completed',
        totalTodos: allTodos.length,
      });
    } else {
      log.info('⏳ Task has incomplete todos, keeping state as IN_PROGRESS', { 
        taskId: input.taskId,
        pendingCount: allTodos.filter(t => t.status !== 'completed').length,
        totalTodos: allTodos.length,
      });
    }

    // ── Step 12: Learning loop (only when task is fully completed) ────────
    if (allTodosCompleted) {
      try {
        log.info('🧠 Step 12: Recording task for learning loop');
        await recordCompletedTaskForLearningActivity(input.workspacePath, {
          id: input.taskId,
          title: task.title,
          description: task.description || undefined,
          filesToModify: task.filesToModify || undefined,
          projectId: task.projectId || input.workspacePath,
        });

        if (response) {
          await captureTaskKnowledgeActivity(
            input.workspacePath,
            { id: input.taskId, title: task.title, projectId: task.projectId || input.workspacePath },
            typeof response === 'string' ? response : String(response),
            task.filesToModify || []
          );
        }
        log.info('✅ Learning loop recorded', { taskId: input.taskId });
      } catch (learningError: unknown) {
        const msg = learningError instanceof Error ? learningError.message : String(learningError);
        log.warn('⚠️ Learning loop recording failed (non-fatal)', { error: msg });
      }
    } else {
      log.info('ℹ️  Skipping learning loop: task has incomplete todos', { taskId: input.taskId });
    }

    // ── Step 13: Build + test verification ───────────────────────────────
    log.info('🧪 Step 13: Running post-agent build and test verification', { taskId: input.taskId });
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
    } catch (testError: unknown) {
      log.warn('⚠️ Post-agent verification failed (non-fatal)', {
        taskId: input.taskId,
        error: (testError as Error).message,
      });
      postAgentTestResult = { ran: false };
    }

    // ── Step 13b: Final commit & push of any uncommitted agent changes ──
    log.info('💾 Step 13b: Checking for uncommitted changes in agent workspace', {
      taskId: input.taskId,
      agentWorkspacePath,
    });
    let finalCommitResult: { committed: boolean; pushed: boolean; commitMessage?: string; branch?: string } = { committed: false, pushed: false };
    try {
      const issueRef = githubIssueNumber ? ` (#${githubIssueNumber})` : '';
      const commitMsg = `chore: final agent changes for task ${input.taskId}${issueRef}`;

      finalCommitResult = await commitAndPushTodoChangesActivity(
        agentWorkspacePath,
        commitMsg,
        input.taskId,
        githubIssueNumber || undefined,
      );

      if (finalCommitResult.committed) {
        log.info('✅ Final uncommitted changes committed and pushed', {
          taskId: input.taskId,
          pushed: finalCommitResult.pushed,
          commitMessage: finalCommitResult.commitMessage,
          branch: finalCommitResult.branch,
        });
      } else {
        log.info('ℹ️  No uncommitted changes found in agent workspace', {
          taskId: input.taskId,
        });
      }
    } catch (commitError: unknown) {
      log.warn('⚠️ Final commit & push failed (non-fatal)', {
        taskId: input.taskId,
        error: (commitError as Error).message,
      });
    }

    // Prepare todo status for PR body (reuse allTodos from Step 10)
    let todoStatusForPR: { total: number; completed: number; pending: number } | undefined;
    if (allTodos.length > 0) {
      const completedCount = allTodos.filter((t) => t.status === 'completed').length;
      todoStatusForPR = {
        total: allTodos.length,
        completed: completedCount,
        pending: allTodos.length - completedCount,
      };
    }

    // ── Step 14: PR creation ─────────────────────────────────────────────
    log.info('🔀 Step 14: Checking PR creation requirements', { 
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
        
        // Reuse githubRepo from earlier (avoid duplicate getProjectRepoActivity call)
        const repo = githubRepo || await getProjectRepoActivity(input.workspacePath);

        if (repo) {
          log.info('🔨 Creating draft pull request with rich context', {
            taskId: input.taskId,
            issueNumber: task.githubIssueNumber,
            agentType: agentType,
            repo: repo,
          });

          prInfo = await createDraftPullRequestActivity(
            repo,
            task.githubIssueNumber ?? 0,
            agentWorkspacePath,
            {
              triggerCommand: input.triggerCommand,
              issueContext: {
                number: task.githubIssueNumber ?? 0,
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
      } catch (prError: unknown) {
        // Don't fail the workflow if PR creation fails
        log.error('❌ Failed to create draft pull request', {
          taskId: input.taskId,
          error: (prError as Error).message,
          stack: (prError as Error).stack,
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

    // ── Step 15: Post completion comment ──────────────────────────────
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

    // ── Step 16: Start todo loop workflow (when pending todos exist) ────
    // Start regardless of PR status — orphaned todos must still be processed.
    // Reuse allTodos from Step 10 to avoid a third getTodosByTaskActivity call.
    const pendingTodosForLoop = allTodos.filter(t => t.status !== 'completed');
    if (pendingTodosForLoop.length > 0) {
      log.info('🔄 Step 16: Starting todo loop workflow for pending todos', {
        taskId: input.taskId,
        pendingCount: pendingTodosForLoop.length,
        totalTodos: allTodos.length,
        hasPR: !!prInfo,
        agentWorkspacePath,
        projectWorkspacePath: input.workspacePath,
      });

      try {
        const todoLoopWorkflowId = `todo-loop-${input.taskId}-${Date.now()}`;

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
          pendingCount: pendingTodosForLoop.length,
        });
      } catch (todoLoopError: unknown) {
        // Don't fail the workflow if todo loop start fails
        log.warn('⚠️  Failed to start todo loop workflow, continuing', {
          taskId: input.taskId,
          error: (todoLoopError as Error).message,
        });
      }
    } else {
      log.info('ℹ️  Skipping todo loop workflow: No pending todos', {
        taskId: input.taskId,
        totalTodos: allTodos.length,
        reason: allTodos.length === 0 ? 'No todos defined' : 'All todos already completed',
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

    // ─── Success path: KPI, experience, return ─────────────────────────────
    try {
      await recordTaskOutcomeKpiActivity(input.workspacePath, {
        taskId: input.taskId,
        taskType: agentType || 'general',
        firstPassSuccess:
          allTodosCompleted &&
          postAgentTestResult.buildPassed !== false &&
          postAgentTestResult.testsPassed !== false,
        reopened: false,
        successful: true,
        runtimeMs: Date.now() - workflowStartMs,
      });
    } catch (kpiError: unknown) {
      log.warn('⚠️ Failed to record KPI task outcome (non-fatal)', {
        taskId: input.taskId,
        error: (kpiError as Error)?.message,
      });
    }

    try {
      await captureExperienceActivity(input.workspacePath, {
        stage: 'execution',
        taskId: input.taskId,
        agentId: agentId || undefined,
        sessionId: resumeSessionId,
        input: {
          promptLength: enhancedPrompt.length,
          triggerCommand: input.triggerCommand || null,
        },
        retrievedContext: {
          retrievalEventId: retrievalEventId || null,
          hasContextPack: true,
        },
        diff: truncateText(response, 2000),
        verification: {
          allTodosCompleted,
          postAgentTestResult,
          prCreated: !!prInfo,
          prNumber: prInfo?.number || null,
        },
        durationMs: Date.now() - workflowStartMs,
        confidence: decisionResult?.decision.confidence,
        outcome: 'success',
      });
    } catch (experienceError: unknown) {
      log.warn('⚠️ Failed to capture execution experience (non-fatal)', {
        taskId: input.taskId,
        error: (experienceError as Error)?.message,
      });
    }

    return {
      success: true,
      sessionId: resumeSessionId ?? task.sessionId ?? null,
      response,
      prInfo: prInfo || undefined,
    };
  } catch (error: unknown) {
    // ─── Error path: track error, update state to blocked, comment, KPI, experience ─
    log.error('❌ Workflow failed with error', { 
      error: (error as Error).message, 
      taskId: input.taskId,
      stack: (error as Error).stack,
      agentName: agentName || 'Unknown',
      agentType: agentType || 'Unknown',
    });
    
    // Track the error for future prevention (use taskForError — no re-fetch needed)
    try {
      await trackErrorActivity(input.workspacePath, {
        agentId: agentId || 'unknown',
        taskId: input.taskId,
        errorType: extractErrorType(error),
        errorMessage: (error as Error).message || String(error),
        errorContext: {
          taskTitle: taskForError?.title,
          taskDescription: taskForError?.description,
          files: [
            ...((taskForError?.filesToModify || []) as string[]),
            ...((taskForError?.filesToRead || []) as string[]),
          ],
          agentType: agentType || 'unknown',
          workflowStep: 'agent-execution',
        },
        resolution: undefined,
      });
      log.info('✅ Error tracked for future prevention', { taskId: input.taskId });
    } catch (trackError: unknown) {
      log.warn('⚠️ Failed to track error', {
        taskId: input.taskId,
        error: (trackError as Error).message,
      });
    }
    
    // Update task state to blocked on error
    log.info('🔄 Updating task state to BLOCKED due to error', { taskId: input.taskId });
    try {
      await updateTaskStateActivity(input.workspacePath, input.taskId, 'blocked');
      log.info('✅ Task state updated to BLOCKED', { taskId: input.taskId });
    } catch (updateError: unknown) {
      log.warn('⚠️ Failed to update task state to BLOCKED', {
        taskId: input.taskId,
        error: (updateError as Error).message,
      });
    }

    if (githubRepo && githubIssueNumber) {
      const errorComment = buildErrorComment({
        agentName,
        agentType,
        taskTitle: `Task ${input.taskId}`,
        errorMessage: truncateText((error as Error).message || String(error), 800),
        workspaceLabel,
      });
      try {
        await createIssueCommentActivity(githubRepo, githubIssueNumber, errorComment);
      } catch (commentError: unknown) {
        log.warn('Failed to post error comment to GitHub', {
          taskId: input.taskId,
          error: (commentError as Error)?.message,
        });
      }
    }

    try {
      await recordTaskOutcomeKpiActivity(input.workspacePath, {
        taskId: input.taskId,
        taskType: agentType || 'general',
        firstPassSuccess: false,
        reopened: false,
        successful: false,
        runtimeMs: Date.now() - workflowStartMs,
      });
    } catch (kpiError: unknown) {
      log.warn('Failed to record KPI failure outcome', {
        taskId: input.taskId,
        error: (kpiError as Error)?.message,
      });
    }

    try {
      await captureExperienceActivity(input.workspacePath, {
        stage: 'execution',
        taskId: input.taskId,
        agentId: agentId || undefined,
        input: {
          triggerCommand: input.triggerCommand || null,
          taskTitle: taskForError?.title || null,
        },
        verification: {
          failed: true,
          errorMessage: (error as Error).message || String(error),
        },
        durationMs: Date.now() - workflowStartMs,
        outcome: 'failed',
      });
    } catch (experienceError: unknown) {
      log.warn('Failed to capture failure experience', {
        taskId: input.taskId,
        error: (experienceError as Error)?.message,
      });
    }

    return {
      success: false,
      sessionId: null,
      error: (error as Error).message,
    };
  }
}
