/**
 * Agent coordination: comment/string builders for GitHub and prompts (deterministic, workflow-safe)
 */

import type { Task } from '../../../database/repositories/task.repository.js';
import { truncateText, formatPlan } from './plan-helpers.js';

export { truncateText };

export function extractErrorType(error: unknown): string {
  if (!error) return 'unknown';

  const message = ((error as Error).message || String(error)).toLowerCase();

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

export function buildStartComment(options: {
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
    '- **Status:** In progress',
    `- Agent: ${options.agentName} (${options.agentType})`,
    `- Task: ${options.task.title}`,
    `- Mode: ${mode}`,
    `- Workspace: \`${options.workspaceLabel}\``,
    '- Plan:',
    formatPlan(options.planLines),
  ].join('\n');
}

export function buildCompletionComment(options: {
  agentName: string;
  agentType: string;
  task: Task;
  isShortTask: boolean;
  prInfo?: { number: number; url: string; title: string } | null;
  responseSnippet?: string;
  /** Optional: build/lint/test checks summary for completion comment */
  checks?: { ran: boolean; buildPassed?: boolean; testsPassed?: boolean; lintPassed?: boolean };
  /** Optional: verify-fix loop result (fix attempts, fixed on attempt) */
  verifyFixResult?: {
    allPassed: boolean;
    buildPassed: boolean;
    lintPassed: boolean;
    testsPassed: boolean;
    fixAttempts: number;
    fixedOnAttempt?: number;
  };
}): string {
  const mode = options.isShortTask ? 'Short task (commit only)' : 'Long task (PR after first commit)';
  const prLine = options.prInfo
    ? `- PR: #${options.prInfo.number} (${options.prInfo.title}) — ${options.prInfo.url}`
    : options.isShortTask
      ? '- PR: not created (short task)'
      : '- PR: not created (no changes or skipped)';

  const details = options.responseSnippet ? `- Notes: ${options.responseSnippet}` : undefined;

  const vf = options.verifyFixResult;
  const checksSource = vf ?? options.checks;
  const checksLine =
    (vf != null || (options.checks?.ran &&
      (options.checks.buildPassed !== undefined ||
        options.checks.lintPassed !== undefined ||
        options.checks.testsPassed !== undefined)))
      ? [
          '- Checks:',
          (checksSource?.buildPassed !== undefined || vf?.buildPassed !== undefined)
            ? (vf ? vf.buildPassed : options.checks?.buildPassed)
              ? 'build ✅'
              : 'build ❌'
            : null,
          (checksSource?.lintPassed !== undefined || vf?.lintPassed !== undefined)
            ? (vf ? vf.lintPassed : options.checks?.lintPassed)
              ? 'lint ✅'
              : 'lint ❌'
            : null,
          (checksSource?.testsPassed !== undefined || vf?.testsPassed !== undefined)
            ? (vf ? vf.testsPassed : options.checks?.testsPassed)
              ? 'tests ✅'
              : 'tests ❌'
            : null,
        ]
          .filter(Boolean)
          .join(' ')
      : undefined;

  const fixAttemptsLine =
    vf != null && vf.fixAttempts > 0
      ? `- Verify-fix: ${vf.fixedOnAttempt != null ? `fixed on attempt ${vf.fixedOnAttempt}` : `${vf.fixAttempts} attempt(s)`}`
      : undefined;

  return [
    '✅ **Agent Completed**',
    '',
    `- Agent: ${options.agentName} (${options.agentType})`,
    `- Task: ${options.task.title}`,
    `- Mode: ${mode}`,
    prLine,
    checksLine,
    fixAttemptsLine,
    details,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildErrorComment(options: {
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

export function buildWorkflowGuidanceLines(
  isShortTask: boolean,
  githubIssueNumber: number | null,
  decisionResult: {
    decision: {
      score: number;
      confidence: number;
      scoreBreakdown: { risk: number };
      routing: Array<{ stage: string; model: string }>;
      requiresEscalation: boolean;
      escalationReason?: string;
    };
    suggestions: {
      preExecution: string[];
      duringExecution: string[];
      postExecution: string[];
    };
  } | null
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
    lines.push(
      `Decision policy score: ${d.score.toFixed(2)} | confidence: ${d.confidence.toFixed(2)} | risk: ${d.scoreBreakdown.risk.toFixed(2)}.`
    );
    lines.push(`Model routing: ${d.routing.map((r) => `${r.stage}:${r.model}`).join(', ')}.`);
    if (d.requiresEscalation) {
      lines.push(
        `Escalation required (${d.escalationReason || 'policy-gate'}): run explicit critic/reviewer checkpoint before finalizing.`
      );
    } else {
      lines.push('Autonomy allowed by policy gate: continue without mandatory human checkpoint.');
    }
    const s = decisionResult.suggestions;
    lines.push(`Pre-execution suggestion: ${s.preExecution.join(' ')}`);
    lines.push(`During-execution suggestion: ${s.duringExecution.join(' ')}`);
    lines.push(`Post-execution suggestion: ${s.postExecution.join(' ')}`);
  }
  // For long tasks: commit, push, open PR from workspace template, then verify
  if (!isShortTask) {
    lines.push(
      'BEFORE running verification, you MUST:',
      '1. Commit your changes with a conventional commit message and push your branch.',
      '2. If there is no pull request yet for this issue, open one. Find the PR template in your workspace (the project you are working in) — e.g. in .github/, repo root, or docs — and use it. Fill every section with your change details: summary, list of changed files, and how it addresses the issue. If the project has no template, write a clear PR description with those details.',
      '3. Only after that, run the verification steps below.'
    );
  }
  lines.push(
    'BEFORE finishing your work, you MUST run these verification steps inside your workspace:',
    '1. Run `yarn build` (or the project build command) and fix any TypeScript/compilation errors.',
    '2. Run `yarn lint` (or the project lint command) and fix any lint errors.',
    '3. Run `yarn test` (or the project test command) and fix any failing tests.',
    'Only consider your work complete when build, lint, and tests all pass.',
    'Do NOT skip verification. Do NOT leave broken builds for later.'
  );
  return lines;
}

export function buildWorkspaceInstructions(agentWorkspacePath: string, todoWorkspacePath?: string): string {
  const effectiveTodoWorkspacePath = todoWorkspacePath ?? agentWorkspacePath;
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

**Todo MCP:** For todo MCP tools, always pass \`workspace_path\`: \`${effectiveTodoWorkspacePath}\`. When working on shared workflow todos, the \`listId\` is the workflow \`taskId\`.

**Knowledge-base MCP:** For kb_list, kb_search, kb_semantic_search, kb_show, kb_delete, and kb_update, always pass \`workspace_path\`: \`${agentWorkspacePath}\`.`;
}

/** Short reference when resuming a session (workspace and MCP rules unchanged from previous turn). Saves tokens. */
export function buildWorkspaceInstructionsResuming(agentWorkspacePath: string): string {
  return `\n\n=== WORKSPACE & RULES ===\nSame as previous turn. Workspace: \`${agentWorkspacePath}\`. MCP and workspace rules unchanged.\n`;
}

export function formatTodosForPrompt(pendingTodos: Array<{ title: string; priority: string }>): string {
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

/**
 * Compact todo reminder for resuming sessions.
 * The full todo list is already in the session chat history — only send a short count
 * so the agent knows to check MCP for current status without wasting tokens.
 */
export function formatTodosForPromptResuming(pendingCount: number): string {
  if (pendingCount === 0) {
    return '\n\n=== TODOS ===\nCheck MCP todo server for current status.';
  }
  return `\n\n=== TODOS (${pendingCount} pending) ===\nFull list in session history. Check MCP todo server for current status and continue where you left off.`;
}

/**
 * One-line workflow guidance reminder for resuming sessions.
 * Full guidance was already sent in the first turn — avoid re-sending the full block.
 */
export function buildWorkflowGuidanceLinesResuming(
  isShortTask: boolean,
  githubIssueNumber: number | null
): string[] {
  const lines = [
    isShortTask
      ? 'Short task: commit directly (no PR).'
      : 'Long task: commit, push, and open a PR from your workspace template with all change details if none exists; then run build + lint + test.',
  ];
  if (githubIssueNumber) {
    lines.push(`Reference issue #${githubIssueNumber} in commits.`);
  }
  lines.push('Before finishing: run build + lint + test, fix any errors.');
  return lines;
}
