/**
 * Planning Workflow
 * Uses planner agent to create detailed implementation plan and todo list
 * Todos are shared between agents via taskId (MCP todo server uses taskId)
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as agentActivities from '../activities/agent.activities.js';
import type * as taskActivities from '../activities/task.activities.js';
import type * as todoActivities from '../activities/todo.activities.js';
import type * as agentWorkspaceActivities from '../activities/agent-workspace.activities.js';
import type * as githubActivities from '../activities/github.activities.js';
import type * as contextPackActivities from '../activities/context-pack.activities.js';
import type * as sessionActivities from '../activities/session.activities.js';
import type * as planValidationActivities from '../activities/plan-validation.activities.js';
import {
  parsePlanningOutput,
  planningContractToMarkdown,
} from '../../contracts/planning.contract.js';
import type { PlanValidationGap } from '../../contracts/plan-validation.contract.js';

const {
  getAgentByTypeActivity,
  getAgentResponseActivity,
} = proxyActivities<typeof agentActivities>({
  startToCloseTimeout: '15 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  getTaskActivity,
  createTaskActivity,
} = proxyActivities<typeof taskActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 1, // No retry - fail fast
  },
});

const {
  createTodosFromPlanActivity,
  getTodosByTaskActivity,
} = proxyActivities<typeof todoActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  createAgentWorkspaceActivity,
  getAgentWorkspaceActivity,
} = proxyActivities<typeof agentWorkspaceActivities>({
  startToCloseTimeout: '5 minutes',
  retry: { maximumAttempts: 1 },
});

const {
  createIssueCommentActivity,
  getProjectRepoActivity,
  getProjectByWorkspaceActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '5 minutes',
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
  getOrCreateSessionIdActivity,
  connectSessionToIssueActivity,
} = proxyActivities<typeof sessionActivities>({
  startToCloseTimeout: '1 minute',
  retry: { maximumAttempts: 2 },
});

const { validatePlanActivity } = proxyActivities<typeof planValidationActivities>({
  startToCloseTimeout: '3 minutes',
  retry: { maximumAttempts: 1 },
});

const GITHUB_COMMENT_SAFE_MAX = 50000;
const PLAN_CHUNK_MAX = 47000;
/** Max iterations for cover-gaps loop (revise plan then re-validate when validation returns gaps) */
const PLAN_COVER_GAPS_MAX_ITERATIONS = 2;

function splitPlanIntoChunks(text: string, maxLength = PLAN_CHUNK_MAX): string[] {
  const source = String(text || '').trim();
  if (!source) {
    return ['(empty plan)'];
  }

  // Prefer paragraph boundaries to keep chunks readable.
  const paragraphs = source.split('\n\n');
  const chunks: string[] = [];
  let current = '';

  for (const paragraph of paragraphs) {
    // If a single paragraph is too large, split hard by size.
    if (paragraph.length > maxLength) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let index = 0; index < paragraph.length; index += maxLength) {
        chunks.push(paragraph.slice(index, index + maxLength));
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (candidate.length <= maxLength) {
      current = candidate;
    } else {
      if (current) {
        chunks.push(current);
      }
      current = paragraph;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * Build prompt for planner to revise the plan using validation gaps (description + suggestedFix).
 * Used in cover-gaps loop; deterministic for workflow replay.
 */
function buildRevisePlanPrompt(
  currentPlan: string,
  gaps: PlanValidationGap[],
  taskTitle: string,
  taskDescription?: string
): string {
  const gapsBlock = gaps
    .map(
      (g, i) =>
        `${i + 1}. ${g.severity ? `[${g.severity}] ` : ''}${g.description}${g.suggestedFix ? ` — Suggested fix: ${g.suggestedFix}` : ''}`
    )
    .join('\n');
  return [
    'Revise the following execution plan to address the validation gaps listed below.',
    'Keep the same structure (## Plan, ## Files to inspect, ## Risks, ## Test plan, ## Rollback, ## Todos).',
    '',
    '---',
    '## Current plan',
    currentPlan,
    '---',
    '## Validation gaps to address',
    gapsBlock,
    '',
    'Output the revised plan in the same format. Use these headings: ## Plan, ## Files to inspect, ## Risks, ## Test plan, ## Rollback, ## Todos.',
    taskTitle ? `Context: Task title: ${taskTitle}` : '',
    taskDescription ? `Task description: ${taskDescription}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export interface PlanningWorkflowInput {
  workspacePath: string;
  taskId?: string; // If provided, use existing task
  githubIssueNumber?: number;
  prompt: string;
  title?: string;
  description?: string;
  projectId?: string; // Required if creating new task
  /**
   * Structured issue details (optional, can be fetched if not provided)
   */
  issueDetails?: {
    title: string;
    body: string;
    url?: string;
    number: number;
    labels?: string[];
    assignees?: string[];
  };
  /**
   * PR-specific details (if this is a PR)
   */
  prDetails?: {
    files?: Array<{
      filename: string;
      additions: number;
      deletions: number;
    }>;
  };
}

export interface PlanningWorkflowOutput {
  success: boolean;
  taskId: string; // ← This is the "todo list ID" - todos are shared via taskId
  plan: string;
  todos: Array<{
    id: string;
    title: string;
    description?: string;
    priority: string;
    status: string;
  }>;
  plannerAgentId: string;
  plannerAgentName: string;
  /** Gaps from plan-validation activity (second model); empty when validation disabled or failed */
  validationGaps?: PlanValidationGap[];
  error?: string;
}

/**
 * Planning Workflow
 * Creates a detailed plan using planner agent and extracts todos
 * Todos are linked to taskId and can be accessed by other agents via MCP
 */
export async function planningWorkflow(
  input: PlanningWorkflowInput
): Promise<PlanningWorkflowOutput> {
  // Log full input received by workflow
  log.info('🧭 [Workflow] Planning Workflow started - Full input received', {
    workspacePath: input.workspacePath,
    taskId: input.taskId,
    githubIssueNumber: input.githubIssueNumber,
    projectId: input.projectId,
    title: input.title,
    hasPrompt: !!input.prompt,
    promptLength: input.prompt?.length || 0,
    hasIssueDetails: !!input.issueDetails,
    hasPRDetails: !!input.prDetails,
    fullInput: JSON.stringify(input, null, 2),
  });
  
  log.info('🧭 Starting Planning Workflow', {
    workspacePath: input.workspacePath,
    taskId: input.taskId,
    githubIssueNumber: input.githubIssueNumber,
  });

  let taskId = input.taskId || '';
  let githubRepo: string | null = null;
  let task: any;

  try {
    // Step 1: Get or create task
    log.info('📋 Step 1: Getting or creating task', { taskId, projectId: input.projectId });
    
    if (taskId) {
      // If taskId is provided, we must use that task
      task = await getTaskActivity(input.workspacePath, taskId);
      if (!task) {
        log.error('Task not found but taskId was provided', { taskId, workspacePath: input.workspacePath });
        return {
          success: false,
          taskId: taskId,
          plan: '',
          todos: [],
          plannerAgentId: '',
          plannerAgentName: '',
          error: `Task ${taskId} not found in workspace. Please ensure the task exists before starting planning workflow.`,
        };
      }
      
      taskId = task.id;
      // Use task's projectId if not provided in input
      if (!input.projectId && task.projectId) {
        log.info('✅ Task loaded with projectId from task', { taskId, title: task.title, projectId: task.projectId });
      } else if (input.projectId) {
        log.info('✅ Task loaded with projectId from input', { taskId, title: task.title, projectId: input.projectId });
      } else {
        log.info('✅ Task loaded', { taskId, title: task.title });
      }
    } else {
      // Create task if taskId is not provided
      log.info('📝 Creating new task for planning', {
        title: input.title || 'Planning Task',
        projectId: input.projectId,
        hasProjectId: !!input.projectId,
      });

      let projectId = input.projectId;

      // If projectId is not provided, try to get it from workspace
      if (!projectId) {
        log.info('🔍 ProjectId not provided, attempting to get project from workspace', {
          workspacePath: input.workspacePath,
        });
        
        try {
          const project = await getProjectByWorkspaceActivity(input.workspacePath);
          
          if (project) {
            projectId = project.id;
            log.info('✅ Project found from workspace', {
              projectId: project.id,
              projectName: project.name,
              githubRepo: project.githubRepo,
            });
            githubRepo = project.githubRepo;
          } else {
            log.error('❌ Project not found in workspace', {
              workspacePath: input.workspacePath,
            });
            return {
              success: false,
              taskId: '',
              plan: '',
              todos: [],
              plannerAgentId: '',
              plannerAgentName: '',
              error: `Cannot create task: Project not found for workspace ${input.workspacePath}. Please ensure the project exists or provide projectId when starting planning workflow.`,
            };
          }
        } catch (error: any) {
          log.error('❌ Failed to get project from workspace', {
            workspacePath: input.workspacePath,
            error: error.message,
          });
          return {
            success: false,
            taskId: '',
            plan: '',
            todos: [],
            plannerAgentId: '',
            plannerAgentName: '',
            error: `Cannot create task: Failed to get project from workspace. ${error.message}`,
          };
        }
      } else {
        log.info('✅ Using provided projectId', { projectId });
      }

      if (!projectId) {
        log.error('❌ ProjectId is still missing after all attempts');
        return {
          success: false,
          taskId: '',
          plan: '',
          todos: [],
          plannerAgentId: '',
          plannerAgentName: '',
          error: 'Cannot create task: projectId is required. Please provide projectId when starting planning workflow.',
        };
      }

      log.info('📋 Creating task with projectId', {
        projectId,
        title: input.title || 'Planning Task',
        githubIssueNumber: input.githubIssueNumber,
      });

      // Log workspacePath from input before passing to activity
      log.info('🔍 [Workflow] WorkspacePath before createTaskActivity', {
        workspacePath: input.workspacePath,
        workspacePathType: typeof input.workspacePath,
        workspacePathLength: input.workspacePath?.length || 0,
        workspacePathFromInput: input.workspacePath,
        isUndefined: input.workspacePath === undefined,
        isNull: input.workspacePath === null,
        isEmpty: input.workspacePath === '',
      });

      task = await createTaskActivity(input.workspacePath, {
        projectId: projectId,
        workspacePath: input.workspacePath,
        githubIssueNumber: input.githubIssueNumber || null,
        title: input.title || 'Planning Task',
        description: input.description || '',
        state: 'BACKLOG',
        priority: 'MEDIUM',
        filesToModify: [],
        filesToRead: [],
        filesToIgnore: [],
        dependencies: [],
        blockers: [],
      }, 'planningWorkflow');

      taskId = task.id;
      log.info('✅ Task created successfully', { 
        taskId, 
        title: task.title, 
        projectId: task.projectId,
        state: task.state,
      });
    }

    // Get GitHub repo if available
    if (input.githubIssueNumber) {
      try {
        githubRepo = await getProjectRepoActivity(input.workspacePath);
      } catch (error: any) {
        log.warn('Could not get GitHub repo, continuing without it', {
          error: error.message,
        });
      }
    }

    // Step 2: Get planner agent
    log.info('🤖 Step 2: Getting planner agent', { taskId });
    
    const plannerAgent = (await getAgentByTypeActivity(input.workspacePath, 'planner')) as { id: string; name: string } | null;
    
    if (!plannerAgent) {
      log.error('❌ Planner agent not found', { taskId });
      return {
        success: false,
        taskId,
        plan: '',
        todos: [],
        plannerAgentId: '',
        plannerAgentName: '',
        error: 'Planner agent not found. Please create a planner agent first.',
      };
    }

    log.info('✅ Planner agent found', {
      taskId,
      agentId: plannerAgent.id,
      agentName: plannerAgent.name,
    });

    // Step 3: Build context pack for planner
    log.info('📦 Step 3: Building context pack for planner', { taskId });
    
    const basePrompt = input.prompt || 
      `Task: ${task.title}\n\n${task.description || ''}`;

    const contextPackResult = await buildContextPackActivity({
      workspacePath: input.workspacePath,
      taskId: taskId,
      agentId: plannerAgent.id,
      agentType: 'planner',
      agentName: plannerAgent.name,
      basePrompt,
    });

    const enhancedPrompt = contextPackResult.prompt;
    log.info('✅ Context pack built', {
      taskId,
      promptLength: enhancedPrompt.length,
    });

    // Step 4: Create or get planner workspace
    log.info('📁 Step 4: Getting or creating planner workspace', { taskId });
    
    let plannerWorkspacePath = await getAgentWorkspaceActivity(
      input.workspacePath,
      plannerAgent.id,
      taskId
    );

    if (!plannerWorkspacePath) {
      plannerWorkspacePath = await createAgentWorkspaceActivity(
        input.workspacePath,
        plannerAgent.id,
        'planner',
        taskId,
        undefined
      );
      log.info('✅ Planner workspace created', {
        workspacePath: plannerWorkspacePath,
      });
    } else {
      log.info('✅ Using existing planner workspace', {
        workspacePath: plannerWorkspacePath,
      });
    }

    // Step 5: Build planning prompt (matching current /plan format)
    const planningPrompt = [
      `Create a practical execution plan for this task.`,
      '',
      'Context:',
      `Title: ${task.title}`,
      task.description ? `Description:\n${task.description}` : 'Description: (empty)',
      input.prompt ? `Additional context:\n${input.prompt}` : '',
      '',
      'Output format (use these headings):',
      '## Plan',
      '## Files to inspect',
      '## Risks',
      '## Test plan',
      '## Rollback',
      '',
      '## Todos',
      'At the end, include a "## Todos" section with actionable todos in this format:',
      '- [ ] **HIGH**: Todo title (description)',
      '- [ ] **MEDIUM**: Another todo',
      '- [ ] **LOW**: Low priority todo',
      '',
      'Each todo should be:',
      '- Actionable and specific',
      '- Include priority (CRITICAL, HIGH, MEDIUM, LOW)',
      '- Have a clear description',
      '- Be independent or note dependencies',
    ]
      .filter(Boolean)
      .join('\n');

    // Step 5a: Get or create session when repo + issue exist (for Cursor chat / resume)
    // Session is scoped to the planner workspace so it doesn't leak into other agent types.
    let sessionInfo: { sessionId: string; isNew: boolean; snapshotWorkspacePath?: string } | null = null;
    if (githubRepo && input.githubIssueNumber) {
      sessionInfo = await getOrCreateSessionIdActivity(githubRepo, input.githubIssueNumber, plannerWorkspacePath);
      log.info('✅ Session for chat (workspace-scoped)', {
        sessionId: sessionInfo.sessionId,
        isNew: sessionInfo.isNew,
        plannerWorkspacePath,
      });
    }

    // Step 6: Execute planner agent (with taskId so MCP can access todos)
    log.info('🚀 Step 5: Executing planner agent', {
      taskId,
      agentId: plannerAgent.id,
      workspacePath: plannerWorkspacePath,
    });

    // Note: getAgentResponseActivity will automatically enhance prompt with MCP todo
    // instructions when taskId is provided (see cursor-agent.service.ts:269)
    const planResult = await getAgentResponseActivity(
      planningPrompt,
      plannerWorkspacePath,
      {
        taskId: taskId, // ← This enables MCP todo access for planner agent
        timeout: 15 * 60 * 1000, // 15 minutes
        modelStage: 'planning',
        resumeSessionId: sessionInfo?.sessionId, // Resume Cursor chat when session exists
      }
    );

    const plan = typeof planResult === 'string' ? planResult : planResult.text;
    const sessionIdFromStream = typeof planResult === 'object' && planResult.sessionId ? planResult.sessionId : undefined;

    // Validate model output contract when JSON is provided.
    // If contract parsing fails, continue with markdown-safe fallback.
    const parsedPlanningContract = parsePlanningOutput(plan || '');
    const normalizedPlan = parsedPlanningContract
      ? planningContractToMarkdown(parsedPlanningContract)
      : (plan || '').trim();

    if (parsedPlanningContract) {
      log.info('✅ Planning output contract validated');
    } else {
      log.warn('⚠️ Planning output did not match JSON contract; falling back to markdown parsing');
    }

    const safePlanForTodoExtraction = normalizedPlan || [
      '## Plan',
      'Investigate task context and define an execution path.',
      '',
      '## Todos',
      '- [ ] **MEDIUM**: Define actionable implementation tasks',
    ].join('\n');

    // Step 5b: Connect session to issue after agent (use stream sessionId when available, else pre-created)
    // Pass plannerWorkspacePath as both snapshot and scope key for workspace-scoped sessions.
    if (sessionInfo && githubRepo && input.githubIssueNumber) {
      const sessionIdToConnect = sessionIdFromStream ?? sessionInfo.sessionId;
      await connectSessionToIssueActivity(
        githubRepo,
        input.githubIssueNumber,
        sessionIdToConnect,
        plannerWorkspacePath,
        plannerWorkspacePath
      );
      log.info('✅ Session connected to issue (workspace-scoped)', { sessionId: sessionIdToConnect, plannerWorkspacePath });
    }

    log.info('✅ Planner agent completed', {
      taskId,
      planLength: plan?.length || 0,
    });

    // Step 6a: Plan validation (best-effort; second model, gaps vs goal/issues).
    // CRITICAL: Validation must never fail the workflow — catch all errors and continue with empty gaps.
    let validationGaps: PlanValidationGap[] = [];
    try {
      const validationResult = await validatePlanActivity({
        planText: safePlanForTodoExtraction,
        goalContext: {
          title: task.title,
          description: task.description ?? input.description,
          prompt: input.prompt,
        },
        issueDetails: input.issueDetails,
        workspacePath: plannerWorkspacePath,
      });
      validationGaps = validationResult.gaps ?? [];
      log.info('✅ Plan validation completed', { gapCount: validationGaps.length });
    } catch (err: any) {
      log.warn('⚠️ Plan validation failed (continuing without gaps)', { error: err?.message ?? String(err) });
      validationGaps = []; // ensure empty on any failure
    }

    // Step 6b: Cover-gaps loop — when validation reported gaps, revise plan up to PLAN_COVER_GAPS_MAX_ITERATIONS times.
    let currentPlan = safePlanForTodoExtraction;
    let iteration = 0;
    while (validationGaps.length > 0 && iteration < PLAN_COVER_GAPS_MAX_ITERATIONS) {
      iteration += 1;
      log.info('🔄 Cover-gaps iteration', { iteration, gapCount: validationGaps.length });
      const revisePrompt = buildRevisePlanPrompt(
        currentPlan,
        validationGaps,
        task.title,
        task.description ?? input.description
      );
      let revisedRaw: string;
      try {
        const reviseResult = await getAgentResponseActivity(
          revisePrompt,
          plannerWorkspacePath,
          {
            taskId: taskId,
            timeout: 15 * 60 * 1000,
            modelStage: 'planning',
            resumeSessionId: sessionInfo?.sessionId,
          }
        );
        revisedRaw = typeof reviseResult === 'string' ? reviseResult : reviseResult.text;
      } catch (err: any) {
        log.warn('⚠️ Revise plan call failed (keeping current plan)', { error: err?.message ?? String(err) });
        break;
      }
      const parsedRevised = parsePlanningOutput(revisedRaw || '');
      if (!parsedRevised) {
        log.warn('⚠️ Revised output parse failed (keeping current plan)');
        break;
      }
      const normalizedRevised = planningContractToMarkdown(parsedRevised);
      let newGaps: PlanValidationGap[] = [];
      try {
        const validationResult = await validatePlanActivity({
          planText: normalizedRevised,
          goalContext: {
            title: task.title,
            description: task.description ?? input.description,
            prompt: input.prompt,
          },
          issueDetails: input.issueDetails,
          workspacePath: plannerWorkspacePath,
        });
        newGaps = validationResult.gaps ?? [];
      } catch (err: any) {
        log.warn('⚠️ Re-validation failed (keeping current plan)', { error: err?.message ?? String(err) });
        break;
      }
      currentPlan = normalizedRevised;
      validationGaps = newGaps;
      log.info('✅ Cover-gaps iteration done', { iteration, gapCount: validationGaps.length });
      if (validationGaps.length === 0) {
        break;
      }
    }
    const finalPlan = currentPlan;

    // Step 7: Extract and create todos from plan
    log.info('📋 Step 6: Extracting todos from plan', { taskId });
    
    const todosResult = await createTodosFromPlanActivity(
      input.workspacePath,
      taskId, // ← Todos are linked to taskId
      finalPlan
    );

    const todos = todosResult.todos || [];
    log.info('✅ Todos extracted and created', {
      taskId,
      todoCount: todosResult.count,
    });

    // Step 8: Verify todos are accessible (for MCP)
    const verifyTodos = await getTodosByTaskActivity(input.workspacePath, taskId);
    log.info('✅ Verified todos accessible via taskId', {
      taskId,
      todoCount: verifyTodos.length,
    });

    // Step 9: Post plan to GitHub (if issue number provided)
    if (input.githubIssueNumber && githubRepo) {
      const fullPlan = finalPlan;
      const planChunks = splitPlanIntoChunks(fullPlan);
      const todosList = todos
        .map((todo, idx) => {
          const priorityEmoji: Record<string, string> = {
            critical: '🔴',
            high: '🟠',
            medium: '🟡',
            low: '🟢',
          };
          const emoji = priorityEmoji[todo.priority] || '⚪';
          
          return `${idx + 1}. ${emoji} **${todo.priority.toUpperCase()}**: ${todo.title}`;
        })
        .join('\n');

      const validationGapsSection =
        validationGaps.length > 0
          ? [
              '',
              '### ⚠️ Plan validation gaps',
              validationGaps
                .map(
                  (g, i) =>
                    `${i + 1}. ${g.severity ? `[${g.severity}] ` : ''}${g.description}${g.suggestedFix ? ` — ${g.suggestedFix}` : ''}`
                )
                .join('\n'),
            ].join('\n')
          : '';

      const summaryComment = [
        '🧭 **Planning Complete**',
        '',
        `**Planner Agent:** ${plannerAgent.name}`,
        `**Task ID:** \`${taskId}\``,
        `**Todo List ID:** \`${taskId}\` (todos are shared via taskId)`,
        `**Plan Length:** ${fullPlan.length} characters`,
        `**Plan Parts:** ${planChunks.length}`,
        '',
        todos.length > 0 ? `### 📋 Todos Extracted (${todosResult.count})\n\n${todosList}` : '',
        validationGapsSection,
        '',
        '### 🔗 Sharing Todos with Other Agents',
        '',
        `Other agents can access these todos via MCP todo server using taskId: \`${taskId}\``,
        `The MCP todo server will automatically load todos for this taskId.`,
        '',
        '<!-- numrh-saas:command-run -->',
      ]
        .filter(Boolean)
        .join('\n');

      await createIssueCommentActivity(
        githubRepo,
        input.githubIssueNumber,
        summaryComment
      );

      for (let index = 0; index < planChunks.length; index++) {
        const partNumber = index + 1;
        const partComment = [
          `## Plan Details (${partNumber}/${planChunks.length})`,
          '',
          planChunks[index].slice(0, GITHUB_COMMENT_SAFE_MAX),
          '',
          '<!-- numrh-saas:command-run -->',
        ].join('\n');

        await createIssueCommentActivity(
          githubRepo,
          input.githubIssueNumber,
          partComment
        );
      }

      log.info('✅ Plan posted to GitHub', {
        taskId,
        issueNumber: input.githubIssueNumber,
        planLength: fullPlan.length,
        planParts: planChunks.length,
      });
    }

    // Step 10: Get full todo details for output
    const fullTodos = await getTodosByTaskActivity(input.workspacePath, taskId);
    
    // Step 11: Return results
    const result: PlanningWorkflowOutput = {
      success: true,
      taskId, // ← This is the "todo list ID" - todos are shared via taskId
      plan: finalPlan,
      todos: fullTodos.map((todo: any) => ({
        id: todo.id,
        title: todo.title,
        description: todo.description || undefined,
        priority: todo.priority,
        status: todo.status,
      })),
      plannerAgentId: plannerAgent.id,
      plannerAgentName: plannerAgent.name,
      ...(validationGaps.length > 0 && { validationGaps }),
    };

    log.info('🎉 Planning workflow completed successfully', {
      taskId,
      planLength: result.plan.length,
      todoCount: result.todos.length,
      note: 'Todos are accessible via MCP using taskId',
    });

    return result;
  } catch (error: any) {
    log.error('❌ Planning workflow failed', {
      taskId,
      error: error.message,
      stack: error.stack,
    });

    return {
      success: false,
      taskId: taskId || '',
      plan: '',
      todos: [],
      plannerAgentId: '',
      plannerAgentName: '',
      error: error.message || String(error),
    };
  }
}
