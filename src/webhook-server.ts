/**
 * GitHub Webhook Handlers
 * 
 * This file contains webhook handler functions that process GitHub events.
 * The Express server setup and routing have been moved to src/server.ts.
 * 
 * Handler functions exported from this file are used by:
 * - src/api/routes/webhook.routes.ts (webhook route handlers)
 */

import { config } from './config/index.js';
import { sessionManager } from './services/session-manager.js';
import { workspaceSnapshot } from './services/workspace-snapshot.js';
import { githubService, buildGitRemoteUrl } from './services/github.js';
import { agentService } from './services/agent.js';
import { prReviewer } from './services/pr-reviewer.js';
import { enhancedPRReviewer } from './services/pr-reviewer-enhanced.js';
import { createWriteStream } from 'fs';
import { join } from 'path';
import { taskService, TaskServiceCallerContext } from './services/task.service.js';
import { projectService } from './services/project.service.js';
import { execCommand, escapeShell } from './utils/shell.js';
import { commandRunService, buildCommandKey } from './services/command-run.service.js';
import { todoService } from './services/todo.service.js';

// Simple console-to-file logger so webhook output is captured in one place
const logFilePath = process.env.LOG_FILE || join(process.cwd(), 'webhook.log');
const logStream = createWriteStream(logFilePath, { flags: 'a' });
const originalConsole = {
  log: console.log,
  info: console.info,
  warn: console.warn,
  error: console.error,
};

const formatArg = (value: any): string => {
  if (value instanceof Error) {
    return `${value.message} ${value.stack || ''}`.trim();
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

const writeLog = (level: 'log' | 'info' | 'warn' | 'error', args: any[]): void => {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] [${level.toUpperCase()}] ${args.map(formatArg).join(' ')}`;
  logStream.write(`${line}\n`);
  (originalConsole[level] || originalConsole.log).apply(console, args);
};

console.log = (...args: any[]) => writeLog('log', args);
console.info = (...args: any[]) => writeLog('info', args);
console.warn = (...args: any[]) => writeLog('warn', args);
console.error = (...args: any[]) => writeLog('error', args);

/**
 * Start Temporal agent coordination workflow for a GitHub issue.
 * Ensures a task exists for the issue, then starts the workflow.
 */
export async function startAgentWorkflowForIssue(
  repo: string,
  issueNum: number,
  issue: any,
  promptOverride?: string,
  triggerCommand?: string,
  providedWorkspacePath?: string // Optional workspace path (for workspace-specific routes)
): Promise<string> {
  // Use provided workspace path if available, otherwise fall back to global config
  const workspacePath = providedWorkspacePath || config.workspacePath;
  
  console.log('🔧 [Webhook] startAgentWorkflowForIssue workspace path resolved', {
    providedWorkspacePath,
    configWorkspacePath: config.workspacePath,
    finalWorkspacePath: workspacePath,
    usingProvided: !!providedWorkspacePath,
    usingConfig: !providedWorkspacePath,
  });

  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    throw new Error(`Project not found for workspace ${workspacePath}`);
  }
  if (!project.project.githubRepo) {
    throw new Error('GitHub repo not configured for this project');
  }

  // Find existing task by GitHub issue number
  const tasks = await taskService.getTasksByProject(workspacePath);
  let task = tasks.find((t) => t.githubIssueNumber === issueNum);

  // Create task if missing
  if (!task) {
    task = await taskService.createTask(workspacePath, {
      projectId: project.project.id,
      githubIssueNumber: issueNum,
      title: issue.title || `Issue #${issueNum}`,
      description: issue.body || '',
      state: 'BACKLOG',
      priority: 'MEDIUM',
      filesToModify: [],
      filesToRead: [],
      filesToIgnore: [],
      dependencies: [],
      blockers: [],
    }, {
      workflowName: 'startAgentWorkflowForIssue',
      activityName: 'direct-call',
      source: 'webhook-server',
      workspaceSource: providedWorkspacePath ? 'function-parameter' : 'config.workspacePath',
      additionalInfo: {
        issueNumber: issueNum,
        repo,
        triggerCommand,
      },
    });
  }

  const { createTemporalClient } = await import('./temporal/client.js');
  const { agentCoordinationWorkflow } = await import('./temporal/workflows/index.js');
  const { getTemporalConfig, getTemporalTimeoutConfig } = await import('./config/temporal.config.js');

  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const temporalTimeouts = getTemporalTimeoutConfig();
  const workflowId = `issue-${issueNum}-${Date.now()}`;

  const prompt =
    typeof promptOverride === 'string' && promptOverride.trim().length > 0
      ? promptOverride.trim()
      : issue.body || issue.title || `Issue #${issueNum}`;

  // Start agent coordination workflow
  await temporalClient.workflow.start(agentCoordinationWorkflow, {
    taskQueue: temporalCfg.taskQueue,
    workflowId,
    args: [
      {
        subagentComplexityThreshold: parseInt(process.env.SUBAGENT_COMPLEXITY_THRESHOLD || '5', 10),
        enableSubagents: process.env.ENABLE_SUBAGENTS !== 'false',
        workspacePath,
        taskId: task.id,
        prompt,
        triggerCommand,
        agentActivityTimeoutMs: temporalTimeouts.agentActivityTimeoutMs,
        agentProcessTimeoutMs: temporalTimeouts.agentProcessTimeoutMs,
      },
    ],
  });

  // Note: Todo loop workflow is now started from agent-coordination.workflow.ts
  // after PR creation, ensuring correct workspace paths are used.
  // This ensures the agent workspace exists before the todo loop workflow starts.
  console.log(`ℹ️  Todo loop workflow will be started from agent coordination workflow after PR creation`);

  return workflowId;
}

type ParsedCommand = {
  command:
    | '/review'
    | '/plan'
    | '/fix'
    | '/implement'
    | '/continue'
    | '/status'
    | '/rerun'
    | '/diff-summary'
    | '/tests'
    | '/check'
    | '/refactor'
    | '/lint'
    | '/security'
    | '/scope'
    | '/explain'
    | '/summarize'
    | '/closeout'
    | '/commit-push';
  force?: boolean;
} | null;

type MentionCommand =
  | '/review'
  | '/plan'
  | '/fix'
  | '/implement'
  | '/impolement'
  | '/continue'
  | '/status'
  | '/rerun'
  | '/diff-summary'
  | '/tests'
  | '/check'
  | '/refactor'
  | '/lint'
  | '/security'
  | '/scope'
  | '/explain'
  | '/summarize'
  | '/closeout'
  | '/commit-push';

function parseMentionCommand(body: string | undefined | null): ParsedCommand {
  const text = (body || '').trim();
  if (!text) return null;

  // Must mention the bot explicitly
  if (!text.toLowerCase().includes('@numrh-saas')) return null;

  // Support one command per comment (first match wins)
  const m = text.match(
    /(^|\s)(\/review|\/plan|\/fix|\/implement|\/impolement|\/continue|\/status|\/rerun|\/diff-summary|\/tests|\/check|\/refactor|\/lint|\/security|\/scope|\/explain|\/summarize|\/closeout|\/commit-push)(\s|$)/i
  );
  if (!m) return null;
  let cmd = m[2].toLowerCase() as MentionCommand;
  // Common typo alias
  if (cmd === '/impolement') cmd = '/implement';

  const force = /\bforce\b/i.test(text);
  return { command: cmd, force };
}

function stripMentionAndCommand(body: string): string {
  // Remove mention + first command token + optional "force" token; keep the rest as extra instructions.
  const text = (body || '').trim();
  // Remove mention
  let out = text.replace(/@numrh-saas/gi, '').trim();
  // Remove first command occurrence
  out = out.replace(
    /(^|\s)(\/review|\/plan|\/fix|\/implement|\/impolement|\/continue|\/status|\/rerun|\/diff-summary|\/tests|\/check|\/refactor|\/lint|\/security|\/scope|\/explain|\/summarize|\/closeout|\/commit-push)(\s|$)/i,
    ' '
  );
  // Remove force token
  out = out.replace(/\bforce\b/i, ' ');
  return out.replace(/\s+/g, ' ').trim();
}

function truncateForGitHub(text: string, maxLength = 50000): string {
  const t = String(text || '').trim();
  if (t.length <= maxLength) return t;
  return `${t.slice(0, maxLength)}\n\n... (truncated, ${t.length - maxLength} more characters)`;
}

async function runWithTimeout<T>(p: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let t: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    t = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    if (t) clearTimeout(t);
  }
}

/**
 * Verify if agent submitted a PR review via GitHub MCP
 * @param repo - Repository name (owner/repo)
 * @param prNumber - Pull request number
 * @param agentStartTime - Timestamp when agent started (to check reviews submitted after this time)
 * @returns Verification result with submission status, review URL, and event type
 */
async function verifyAgentReviewSubmission(
  repo: string,
  prNumber: number,
  agentStartTime: number
): Promise<{
  submitted: boolean;
  reviewUrl: string | null;
  reviewId: number | null;
  reviewEvent: string | null;
}> {
  try {
    // Wait a bit longer for review to be submitted by agent
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // Get bot username to verify review author
    let botUsername: string | null = null;
    try {
      const userResult = await execCommand('gh api user --jq .login');
      botUsername = userResult.stdout.trim(); // --jq .login returns just the username string, not JSON
      console.log(`🔍 Verifying review submission by bot: ${botUsername}`);
    } catch (e: any) {
      console.warn(`⚠️ Could not get bot username: ${e.message}`);
    }
    
    // Get all recent reviews (last 10, sorted by submission time)
    const reviewsResult = await execCommand(
      `gh api repos/${repo}/pulls/${prNumber}/reviews --jq 'sort_by(.submitted_at) | reverse | .[0:10]'`
    );
    const recentReviews = JSON.parse(reviewsResult.stdout || '[]');
    
    if (!Array.isArray(recentReviews) || recentReviews.length === 0) {
      console.log(`ℹ️  No reviews found for PR #${prNumber}`);
      return { submitted: false, reviewUrl: null, reviewId: null, reviewEvent: null };
    }
    
    // Find review submitted by bot after agent started
    const now = Date.now();
    const maxAge = 10 * 60 * 1000; // 10 minutes max age
    
    for (const review of recentReviews) {
      if (!review.submitted_at || !review.user || review.state === 'PENDING') {
        continue;
      }
      
      const reviewTime = new Date(review.submitted_at).getTime();
      const isAfterStart = reviewTime >= agentStartTime;
      const isFromBot = botUsername ? review.user.login === botUsername : true; // If we can't get bot username, accept any recent review
      const isRecent = (now - reviewTime) < maxAge;
      const isSubmitted = review.state !== 'PENDING' && review.state !== 'DISMISSED';
      
      if (isAfterStart && isFromBot && isRecent && isSubmitted) {
        // Additional verification: check if review body contains expected content
        const hasExpectedContent = 
          review.body?.includes('Business Logic Review') ||
          review.body?.includes('Code Quality Review') ||
          review.body?.includes('Security Review') ||
          review.body?.includes('Technical Review') ||
          review.body?.includes('Comprehensive Review') ||
          review.body?.includes('Todo Coverage');
        
        if (hasExpectedContent || !botUsername) {
          // Map GitHub review state to event type
          const reviewEvent = review.state === 'APPROVED' ? 'APPROVE' : 
                             review.state === 'CHANGES_REQUESTED' ? 'REQUEST_CHANGES' : 
                             review.state === 'COMMENTED' ? 'COMMENT' : null;
          
          console.log(`✅ Verified review submitted by agent:`);
          console.log(`   Review ID: ${review.id}`);
          console.log(`   URL: ${review.html_url}`);
          console.log(`   State: ${review.state}`);
          console.log(`   Submitted at: ${review.submitted_at}`);
          console.log(`   Author: ${review.user.login}`);
          
          return {
            submitted: true,
            reviewUrl: review.html_url,
            reviewId: review.id,
            reviewEvent
          };
        }
      }
    }
    
    console.log(`⚠️  Could not find review submitted by agent after ${agentStartTime}`);
    console.log(`   Checked ${recentReviews.length} recent reviews`);
    if (botUsername) {
      console.log(`   Looking for reviews by: ${botUsername}`);
    }
    
    return { submitted: false, reviewUrl: null, reviewId: null, reviewEvent: null };
  } catch (e: any) {
    console.warn(`⚠️ Could not verify review submission: ${e.message}`);
    console.warn(`   Stack: ${e.stack}`);
    // Continue anyway - agent may have submitted it
    return { submitted: false, reviewUrl: null, reviewId: null, reviewEvent: null };
  }
}

async function resolveSnapshotWorkspaceForIssue(repo: string, issueNum: number): Promise<{
  workspacePath: string;
  sessionId: string | null;
  cleanupWorkspace: boolean;
}> {
  // Use Temporal activity function directly
  const { resolveSnapshotWorkspaceForIssueActivity } = await import('./temporal/activities/file.activities.js');
  return resolveSnapshotWorkspaceForIssueActivity(repo, issueNum);
}

async function runAllowlistedChecks(input: {
  cwd: string;
  mode: 'check' | 'tests-default' | 'tests-full';
  timeoutMs: number;
}): Promise<{ ok: boolean; steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> }> {
  // Use Temporal activity function directly (activities are regular async functions)
  // They get retry/timeout benefits when called from workflows, but can be called directly too
  const { runBuildChecksActivity } = await import('./temporal/activities/build.activities.js');
  return runBuildChecksActivity({ workspacePath: input.cwd, mode: input.mode, timeoutMs: input.timeoutMs });
}

function isBotUser(comment: any): boolean {
  const userLogin = comment?.user?.login || '';
  const userType = comment?.user?.type || '';
  return (
    userType === 'Bot' ||
    userLogin.includes('[bot]') ||
    userLogin.endsWith('[bot]') ||
    userLogin === 'github-actions[bot]' ||
    userLogin === 'dependabot[bot]'
  );
}

async function createPRCheckoutSnapshot(repo: string, prNumber: number, workspacePath?: string): Promise<string> {
  // Use Temporal activity function directly (activities are regular async functions)
  // Pass workspace path from webhook URL when available so PR snapshot uses correct git repo
  const { createPRCheckoutWorktreeActivity } = await import('./temporal/activities/github.activities.js');
  return createPRCheckoutWorktreeActivity(repo, prNumber, workspacePath);
}

function collectRightSideLinesFromPatch(patch: string): Set<number> {
  const out = new Set<number>();
  let newLine = 0;
  for (const raw of (patch || '').split('\n')) {
    if (raw.startsWith('@@')) {
      const m = raw.match(/\+(\d+)(?:,\d+)?/);
      if (m?.[1]) newLine = parseInt(m[1], 10);
      continue;
    }
    if (raw.startsWith('+++') || raw.startsWith('---') || raw.startsWith('diff ') || raw.startsWith('index ')) {
      continue;
    }
    if (raw.startsWith('+')) {
      out.add(newLine);
      newLine += 1;
      continue;
    }
    if (raw.startsWith(' ')) {
      out.add(newLine);
      newLine += 1;
      continue;
    }
    if (raw.startsWith('-')) {
      // old-side deletion, doesn't advance newLine
      continue;
    }
  }
  return out;
}

async function getPRDiffLineMap(repo: string, prNumber: number): Promise<Map<string, Set<number>>> {
  // Use Temporal activity function directly (activities are regular async functions)
  const { getPRDiffLineMapActivity } = await import('./temporal/activities/github.activities.js');
  return getPRDiffLineMapActivity(repo, prNumber);
}

/**
 * Format comment with before/after code snippets
 */
function formatCommentWithCodeSnippets(
  description: string,
  beforeCode?: string,
  afterCode?: string,
  contextBefore: string[] = [],
  contextAfter: string[] = []
): string {
  const parts: string[] = [description];
  
  if (beforeCode || afterCode) {
    parts.push('\n\n**Code Change:**\n');
    
    if (beforeCode) {
      parts.push('**Before:**\n');
      parts.push('```typescript\n');
      if (contextBefore.length > 0) {
        parts.push(contextBefore.join('\n'));
        parts.push('\n');
      }
      parts.push(`- ${beforeCode}`);
      if (contextAfter.length > 0) {
        parts.push('\n');
        parts.push(contextAfter.join('\n'));
      }
      parts.push('\n```\n');
    }
    
    if (afterCode) {
      parts.push('**After (Suggested):**\n');
      parts.push('```typescript\n');
      if (contextBefore.length > 0) {
        parts.push(contextBefore.join('\n'));
        parts.push('\n');
      }
      parts.push(`+ ${afterCode}`);
      if (contextAfter.length > 0) {
        parts.push('\n');
        parts.push(contextAfter.join('\n'));
      }
      parts.push('\n```\n');
    }
  }
  
  return parts.join('');
}

function formatAlreadyProcessed(run: { resultUrl: string | null; command: string; status: string }): string {
  const link = run.resultUrl ? `\n\nResult: ${run.resultUrl}` : '';
  return `ℹ️ **Already processed**\n\nCommand: \`${run.command}\`\nStatus: \`${run.status}\`${link}\n\n<!-- numrh-saas:command-run -->`;
}

function formatProcessing(run: { command: string }): string {
  return `⏳ **Processing**\n\nCommand: \`${run.command}\`\n\n<!-- numrh-saas:command-run -->`;
}

function formatStatus(runs: Array<{ command: string; status: string; resultUrl?: string | null; createdAt?: string }>): string {
  if (!runs.length) {
    return `ℹ️ **Status**\n\nNo command history found for this target.\n\n<!-- numrh-saas:command-run -->`;
  }
  const lines = runs.slice(0, 5).map((r) => {
    const link = r.resultUrl ? ` — ${r.resultUrl}` : '';
    const when = r.createdAt ? ` (${r.createdAt})` : '';
    return `- \`${r.command}\`: **${r.status}**${when}${link}`;
  });
  return `ℹ️ **Status**\n\nRecent commands:\n${lines.join('\n')}\n\n<!-- numrh-saas:command-run -->`;
}

async function getPRFilesSummary(repo: string, prNumber: number): Promise<{
  totalFiles: number;
  totalAdditions: number;
  totalDeletions: number;
  files: Array<{ filename: string; additions: number; deletions: number; status: string }>;
}> {
  // Use Temporal activity function directly (activities are regular async functions)
  const { getPRFilesSummaryActivity } = await import('./temporal/activities/github.activities.js');
  return getPRFilesSummaryActivity(repo, prNumber);
}

async function getIssueDetailsForPrompt(repo: string, issueNumber: number): Promise<{ title: string; body: string; url?: string }> {
  // Use Temporal activity function directly
  const { getIssueDetailsForPromptActivity } = await import('./temporal/activities/github.activities.js');
  return getIssueDetailsForPromptActivity(repo, issueNumber);
}

async function getPRDetailsForPrompt(repo: string, prNumber: number): Promise<{ title: string; body: string; url?: string }> {
  // Use Temporal activity function directly (activities are regular async functions)
  const { getPRDetailsActivity } = await import('./temporal/activities/github.activities.js');
  return getPRDetailsActivity(repo, prNumber);
}

export async function handleMentionCommandFromIssueComment(payload: {
  repo: string;
  issue: any;
  comment: any;
  workspacePath?: string; // Optional workspace path (for workspace-specific routes)
}): Promise<void> {
  const { repo, issue, comment, workspacePath: providedWorkspacePath } = payload;
  const issueNum = issue.number;

  // Log received workspace path
  console.log('📥 [Webhook] handleMentionCommandFromIssueComment called', {
    repo,
    issueNum,
    providedWorkspacePath,
    hasProvidedWorkspacePath: !!providedWorkspacePath,
    configWorkspacePath: config.workspacePath,
  });

  if (!comment || isBotUser(comment)) return;
  const parsed = parseMentionCommand(comment.body);
  if (!parsed) return;
  if ((comment.body || '').includes('<!-- numrh-saas:command-run -->')) return;

  // Use provided workspace path if available, otherwise fall back to global config
  const workspacePath = providedWorkspacePath || config.workspacePath;
  
  // Log final workspace path being used
  console.log('🔧 [Webhook] Workspace path resolved', {
    providedWorkspacePath,
    configWorkspacePath: config.workspacePath,
    finalWorkspacePath: workspacePath,
    usingProvided: !!providedWorkspacePath,
    usingConfig: !providedWorkspacePath,
  });
  const isPR = !!issue.pull_request;
  const targetType = isPR ? 'pr' : 'issue';
  const targetNumber = issueNum;

  // /status does not consume idempotency slot; it only reports.
  if (parsed.command === '/status') {
    const recent = await commandRunService.getRecentByTarget(workspacePath, { repo, targetType, targetNumber, limit: 5 });
    await githubService.postComment(
      repo,
      issueNum,
      formatStatus(
        recent.map((r) => ({
          command: r.command,
          status: r.status,
          resultUrl: r.resultUrl,
          createdAt: r.createdAt?.toISOString?.() || undefined,
        }))
      )
    );
    return;
  }

  // /rerun: re-run the most recent command for this target (overrides idempotency).
  if (parsed.command === '/rerun') {
    const recent = await commandRunService.getRecentByTarget(workspacePath, { repo, targetType, targetNumber, limit: 5 });
    const last = recent.find((r) => r.command !== '/status' && r.command !== '/rerun');
    if (!last) {
      await githubService.postComment(repo, issueNum, `⚠️ **Nothing to rerun**\n\nNo previous command found.\n\n<!-- numrh-saas:command-run -->`);
      return;
    }
    const rerunKey = `${buildCommandKey(repo, targetType, targetNumber, last.command)}:rerun:${Date.now()}`;
    const run = await commandRunService.start(workspacePath, {
      repo,
      targetType,
      targetNumber,
      command: last.command,
      sourceCommentId: comment.id ? String(comment.id) : null,
      sourceCommentUrl: comment.html_url || null,
      commandKeyOverride: rerunKey,
      forceNew: true,
    });
    await githubService.postComment(repo, issueNum, `🔁 **Rerun started**\n\nCommand: \`${run.command}\`\n\n<!-- numrh-saas:command-run -->`);
    // continue execution below by setting parsed.command to last.command and commandKey to rerunKey
    (parsed as any).command = last.command;
    // fall through using rerunKey
    (parsed as any).__commandKeyOverride = rerunKey;
  }

  const commandKeyOverride = (parsed as any).__commandKeyOverride as string | undefined;
  const baseKey = buildCommandKey(repo, targetType, targetNumber, parsed.command);
  const forceKey = parsed.force ? `${baseKey}:force:${Date.now()}` : undefined;
  const commandKey = commandKeyOverride || forceKey || baseKey;

  if (!parsed.force && !commandKeyOverride) {
    const existing = await commandRunService.getByKey(workspacePath, commandKey);
    if (existing) {
      await githubService.postComment(repo, issueNum, formatAlreadyProcessed(existing));
      return;
    }
  }

  const run = await commandRunService.start(workspacePath, {
    repo,
    targetType,
    targetNumber,
    command: parsed.command,
    sourceCommentId: comment.id ? String(comment.id) : null,
    sourceCommentUrl: comment.html_url || null,
    commandKeyOverride: commandKey,
    forceNew: !!(parsed.force || commandKeyOverride),
  });

  await githubService.postComment(repo, issueNum, formatProcessing({ command: run.command }));

  try {
    if (parsed.command === '/plan') {
      const extra = stripMentionAndCommand(comment.body || '');
      const targetLabel = isPR ? `PR #${issueNum}` : `Issue #${issueNum}`;

      const details = isPR
        ? await getPRDetailsForPrompt(repo, issueNum)
        : await getIssueDetailsForPrompt(repo, issueNum);

      const filesSummary = isPR ? await getPRFilesSummary(repo, issueNum) : null;
      const topFiles =
        filesSummary?.files?.slice(0, 15).map((f) => `- ${f.filename} (+${f.additions} -${f.deletions})`).join('\n') || '';

      // Build planning prompt
      const prompt = [
        `Create a practical execution plan for ${targetLabel}.`,
        '',
        'Context:',
        `Title: ${details.title}`,
        details.url ? `URL: ${details.url}` : '',
        details.body ? `Description:\n${details.body}` : 'Description: (empty)',
        extra ? `Extra instructions from user comment:\n${extra}` : '',
        filesSummary ? `Changed files (top):\n${topFiles || '(none)'}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      // Get or create task for this issue/PR
      const project = await projectService.getProjectByWorkspace(workspacePath);
      if (!project) {
        await githubService.postComment(
          repo,
          issueNum,
          `⚠️ **Project not found**\n\nCould not find project for workspace.\n\n<!-- numrh-saas:command-run -->`
        );
        await commandRunService.markDone(workspacePath, commandKey, {
          url: null,
          json: { kind: 'plan', skipped: true, reason: 'project_not_found' },
        });
        return;
      }

      const tasks = await taskService.getTasksByProject(workspacePath);
      let task = tasks.find((t) => t.githubIssueNumber === issueNum);

      if (!task) {
        task = await taskService.createTask(workspacePath, {
          projectId: project.project.id,
          githubIssueNumber: issueNum,
          title: details.title || `${isPR ? 'PR' : 'Issue'} #${issueNum}`,
          description: details.body || '',
          state: 'BACKLOG',
          priority: 'MEDIUM',
          filesToModify: [],
          filesToRead: [],
          filesToIgnore: [],
          dependencies: [],
          blockers: [],
        }, {
          workflowName: 'handleMentionCommandFromIssueComment',
          activityName: 'direct-call',
          source: 'webhook-server',
          workspaceSource: providedWorkspacePath ? 'function-parameter' : 'config.workspacePath',
          additionalInfo: {
            issueNumber: issueNum,
            repo,
            command: '/plan',
            isPR,
          },
        });
      }

      // Start planning workflow
      const { createTemporalClient } = await import('./temporal/client.js');
      const { planningWorkflow } = await import('./temporal/workflows/planning.workflow.js');
      const { getTemporalConfig } = await import('./config/temporal.config.js');

      const temporalClient = await createTemporalClient();
      const temporalCfg = getTemporalConfig();
      const workflowId = `plan-${issueNum}-${Date.now()}`;

      // Prepare issue details for workflow
      const issueDetails = {
        title: details.title,
        body: details.body || '',
        url: details.url,
        number: issueNum,
      };

      // Prepare PR details if applicable
      const prDetails = isPR && filesSummary ? {
        files: filesSummary.files?.slice(0, 15).map((f) => ({
          filename: f.filename,
          additions: f.additions,
          deletions: f.deletions,
        })) || [],
      } : undefined;

      // Log workflow input before starting
      const workflowInput = {
        workspacePath,
        taskId: task.id,
        githubIssueNumber: issueNum,
        prompt,
        title: details.title,
        description: details.body,
        projectId: project.project.id,
        issueDetails, // ← Structured issue details
        prDetails,   // ← PR-specific details (if applicable)
      };
      
      console.log('🚀 [Webhook] Starting planning workflow', {
        workflowId,
        workspacePath,
        taskId: task.id,
        githubIssueNumber: issueNum,
        projectId: project.project.id,
        hasIssueDetails: !!issueDetails,
        hasPRDetails: !!prDetails,
        fullInput: JSON.stringify(workflowInput, null, 2),
      });

      await temporalClient.workflow.start(planningWorkflow, {
        taskQueue: temporalCfg.taskQueue,
        workflowId,
        args: [workflowInput],
      });

      await githubService.postComment(
        repo,
        issueNum,
        `🧭 **Planning started**\n\nWorkflow ID: \`${workflowId}\`\nTask ID: \`${task.id}\`\n\nPlanning workflow is running. The plan and todos will be posted when complete.\n\n<!-- numrh-saas:command-run -->`
      );

      await commandRunService.markDone(workspacePath, commandKey, {
        url: null,
        json: { kind: 'plan', workflowId, taskId: task.id },
      });
      return;
    }

    if (parsed.command === '/continue') {
      const extra = stripMentionAndCommand(comment.body || '');

      // PR: continue work and push updates to the PR branch.
      if (isPR) {
        const prNumber = issueNum;
        const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
        const prInfo = JSON.parse(prView.stdout || '{}');
        const prBody = String(prInfo.body || '');
        const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
        const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

        // Prefer resuming from an existing linked-issue session if available.
        let runPath = workspacePath;
        let cleanup = false;
        let resumeSessionId: string | undefined;
        if (linkedIssue) {
          const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
          if (sessionInfo?.snapshotWorkspacePath) {
            runPath = sessionInfo.snapshotWorkspacePath;
            resumeSessionId = sessionInfo.sessionId || undefined;
          }
        }

        // Fallback: run directly in a PR checkout snapshot (no session resume).
        if (runPath === workspacePath) {
          runPath = await createPRCheckoutSnapshot(repo, prNumber, workspacePath);
          cleanup = true;
        }

        try {
          const prompt = [
            'Continue the previous work.',
            extra ? `Extra instructions from user comment:\n${extra}` : '',
          ]
            .filter(Boolean)
            .join('\n');

          const responseText = await agentService.spawnAgentAndCollectResponse(prompt, runPath, {
            resumeSessionId,
            timeout: 10 * 60 * 1000,
          });

          // Update the existing PR by committing/pushing to its head branch.
          const prUpdate = await githubService.updatePullRequestFromWorkspace(
            repo,
            prNumber,
            runPath,
            linkedIssue ? `Continue work (PR #${prNumber}, issue #${linkedIssue})` : `Continue work (PR #${prNumber})`
          );

          const prLine = prUpdate?.url ? `\n\nPR updated: ${prUpdate.url}` : '';
          await githubService.postComment(
            repo,
            issueNum,
            `▶️ **Continue**\n\n${truncateForGitHub(responseText)}${prLine}\n\n<!-- numrh-saas:command-run -->`
          );
          await commandRunService.markDone(workspacePath, commandKey, {
            url: prUpdate?.url || null,
            json: { kind: 'continue', prNumber, linkedIssue: linkedIssue || null, updatedPR: !!prUpdate },
          });
          return;
        } finally {
          if (cleanup && runPath && runPath !== workspacePath) {
            await workspaceSnapshot.cleanup(runPath, workspacePath);
          }
        }
      }

      // Issue: resume if session exists, else start workflow.
      const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
      if (sessionInfo?.snapshotWorkspacePath) {
        const prompt = [
          'Continue the previous work.',
          extra ? `Extra instructions from user comment:\n${extra}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
          resumeSessionId: sessionInfo.sessionId,
          timeout: 10 * 60 * 1000,
        });

        // Option 2: If a draft PR exists, update it by pushing new commits to the same branch.
        // If no PR exists, create a new draft PR.
        const prInfo = await githubService.createDraftPullRequest(repo, issueNum, sessionInfo.snapshotWorkspacePath, {
          title: `[Draft] Continue - Issue #${issueNum}`,
          commitMessage: `Continue work for issue #${issueNum}`,
        });

        const prLine = prInfo?.url ? `\n\nPR: ${prInfo.url}` : '';
        await githubService.postComment(
          repo,
          issueNum,
          `▶️ **Continue**\n\n${truncateForGitHub(responseText)}${prLine}\n\n<!-- numrh-saas:command-run -->`
        );
        await commandRunService.markDone(workspacePath, commandKey, {
          url: prInfo?.url || null,
          json: { kind: 'continue', resumed: true, issueNumber: issueNum, prCreatedOrUpdated: !!prInfo },
        });
        return;
      }

      const details = await getIssueDetailsForPrompt(repo, issueNum);
      const prompt = [
        `Continue work for Issue #${issueNum}.`,
        '',
        `Title: ${details.title}`,
        details.url ? `URL: ${details.url}` : '',
        details.body ? `Description:\n${details.body}` : 'Description: (empty)',
        extra ? `Extra instructions from user comment:\n${extra}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, prompt, '/continue', workspacePath);
      await githubService.postComment(
        repo,
        issueNum,
        `🤖 **Continue started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'continue', workflowId, issueNumber: issueNum } });
      return;
    }

    if (parsed.command === '/implement') {
      const extra = stripMentionAndCommand(comment.body || '');

      // /implement: starts the actual agent coordination workflow (writes code, may create draft PR for longer tasks).
      // For PRs, we attempt to find a linked issue (e.g., "Fixes #123") and start work on that issue.

      if (isPR) {
        const prNumber = issueNum;
        const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
        const prInfo = JSON.parse(prView.stdout || '{}');
        const prBody = String(prInfo.body || '');
        const prTitle = String(prInfo.title || `PR #${prNumber}`);
        const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
        const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

        if (!linkedIssue) {
          await githubService.postComment(
            repo,
            issueNum,
            `⚠️ **/implement needs a linked issue**\n\nI couldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`@numrh-saas /implement\` on the issue.\n\n<!-- numrh-saas:command-run -->`
          );
          await commandRunService.markDone(workspacePath, commandKey, {
            url: null,
            json: { kind: 'implement', skipped: true, reason: 'no_linked_issue', prNumber },
          });
          return;
        }

        const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
        const issueInfo = JSON.parse(issueView.stdout || '{}');

        const prompt = [
          `Implement the requested work for Issue #${linkedIssue} (triggered from PR #${prNumber}).`,
          '',
          `PR Title: ${prTitle}`,
          prInfo.url ? `PR URL: ${String(prInfo.url)}` : '',
          extra ? `Extra instructions from user comment:\n${extra}` : '',
          '',
          `Issue Title: ${String(issueInfo.title || `Issue #${linkedIssue}`)}`,
          issueInfo.url ? `Issue URL: ${String(issueInfo.url)}` : '',
          issueInfo.body ? `Issue Description:\n${String(issueInfo.body)}` : 'Issue Description: (empty)',
        ]
          .filter(Boolean)
          .join('\n');

        const workflowId = await startAgentWorkflowForIssue(repo, linkedIssue, issueInfo, prompt, '/implement', workspacePath);
        await githubService.postComment(
          repo,
          issueNum,
          `🤖 **Implementation started**\n\nLinked Issue: #${linkedIssue}\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`
        );
        await commandRunService.markDone(workspacePath, commandKey, {
          url: null,
          json: { kind: 'implement', workflowId, linkedIssue, prNumber },
        });
        return;
      }

      // Issue: start workflow directly for this issue.
      const issueDetails = await getIssueDetailsForPrompt(repo, issueNum);
      const issuePrompt = [
        `Implement the requested work for Issue #${issueNum}.`,
        '',
        `Title: ${issueDetails.title}`,
        issueDetails.url ? `URL: ${issueDetails.url}` : '',
        issueDetails.body ? `Description:\n${issueDetails.body}` : 'Description: (empty)',
        extra ? `Extra instructions from user comment:\n${extra}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, issuePrompt, '/implement', workspacePath);
      await githubService.postComment(
        repo,
        issueNum,
        `🤖 **Implementation started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', workflowId, issueNumber: issueNum } });
      return;
    }

    if (parsed.command === '/review') {
      if (!isPR) {
        const msg = `⚠️ **/review is for Pull Requests only**\n\nPlease run this command on a PR comment thread.\n\n<!-- numrh-saas:command-run -->`;
        await githubService.postComment(repo, issueNum, msg);
        await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'review', skipped: true, reason: 'not_a_pr' } });
        return;
      }

      const prNumber = issueNum;
      const snapshotPath = await createPRCheckoutSnapshot(repo, prNumber, workspacePath);

      try {
        // Get PR diff with context for code snippets
        let diffWithContext: Map<string, Array<{
          line: number;
          oldLine?: string;
          newLine?: string;
          oldLineNumber?: number;
          newLineNumber: number;
          contextBefore: string[];
          contextAfter: string[];
          changeType: 'added' | 'deleted' | 'modified';
        }>> = new Map();
        
        try {
          const { getPRDiffWithContextActivity } = await import('./temporal/activities/github.activities.js');
          diffWithContext = await getPRDiffWithContextActivity(repo, prNumber, 3);
          console.log(`📋 Got PR diff with context: ${diffWithContext.size} files`);
        } catch (e: any) {
          console.warn(`⚠️ Could not get PR diff with context: ${e.message}`);
          // Continue without diff context
        }

        // Use enhanced reviewer with agent and GitHub MCP
        console.log(`🤖 Using enhanced review agent with GitHub MCP for PR #${prNumber}`);
        // Record agent start time for verification
        const agentStartTime = Date.now();
        const review = await enhancedPRReviewer.reviewPullRequestWithAgent(repo, prNumber, snapshotPath);

        // Use inline comments from agent if available, otherwise build from review
        let inlineComments: Array<{ path: string; line: number; body: string; side: 'RIGHT' }> = [];
        
        if (review.inlineComments && review.inlineComments.length > 0) {
          // Use agent-provided inline comments and enhance with code snippets if available
          inlineComments = review.inlineComments.slice(0, 20).map(c => {
            let body = c.body;
            
            // If comment doesn't have code blocks, try to enhance it with diff context
            if (!body.includes('```') && diffWithContext.size > 0) {
              const fileChanges = diffWithContext.get(c.path);
              if (fileChanges) {
                const change = fileChanges.find(ch => ch.newLineNumber === c.line);
                if (change) {
                  body = formatCommentWithCodeSnippets(
                    body,
                    change.oldLine,
                    change.newLine,
                    change.contextBefore,
                    change.contextAfter
                  );
                }
              }
            }
            
            // If comment already has beforeCode/afterCode from agent, use those
            if (c.beforeCode || c.afterCode) {
              body = formatCommentWithCodeSnippets(
                body,
                c.beforeCode,
                c.afterCode,
                c.contextBefore || [],
                c.contextAfter || []
              );
            }
            
            return {
              path: c.path,
              line: c.line,
              body: body,
              side: (c.side || 'RIGHT') as 'RIGHT',
            };
          });
        } else {
          // Fallback to building inline comments from review results
          try {
            const lineMap = await getPRDiffLineMap(repo, prNumber);
            const candidates = (review.comments || [])
              .filter((c: any) => c?.path && typeof c.line === 'number' && c.line > 0 && typeof c.body === 'string' && c.body.trim().length > 0)
              .slice(0, 50);

            inlineComments = candidates
              .filter((c: any) => {
                const allowed = lineMap.get(c.path);
                return allowed ? allowed.has(c.line) : false;
              })
              .slice(0, 20)
              .map((c: any) => {
                let body = c.body;
                
                // Try to enhance with diff context
                if (diffWithContext.size > 0) {
                  const fileChanges = diffWithContext.get(c.path);
                  if (fileChanges) {
                    const change = fileChanges.find(ch => ch.newLineNumber === c.line);
                    if (change) {
                      body = formatCommentWithCodeSnippets(
                        body,
                        change.oldLine,
                        change.newLine,
                        change.contextBefore,
                        change.contextAfter
                      );
                    }
                  }
                }
                
                return { path: c.path, line: c.line, body: body, side: 'RIGHT' as const };
              });
          } catch {
            // Non-fatal: fallback to body-only review
          }
        }

        // Build comprehensive review body
        const bodyParts = [
          '## /review — Comprehensive Review',
          '',
          review.summary || '',
          '',
        ];

        // Add Todo Coverage section if available
        if (review.todoCoverage && review.todoCoverage.totalTodos > 0) {
          bodyParts.push('### Todo Coverage', '');
          bodyParts.push(`**Status:** ${review.todoCoverage.coveredTodos}/${review.todoCoverage.totalTodos} todos covered (${Math.round((review.todoCoverage.coveredTodos / review.todoCoverage.totalTodos) * 100)}%)`, '');
          
          if (review.todoCoverage.coveredTodosList.length > 0) {
            bodyParts.push('#### ✅ Covered Todos:', '');
            review.todoCoverage.coveredTodosList.forEach(todo => {
              bodyParts.push(`- **[${todo.priority.toUpperCase()}]** ${todo.title}`);
            });
            bodyParts.push('');
          }
          
          if (review.todoCoverage.missingTodos.length > 0) {
            bodyParts.push('#### ❌ Missing Todos:', '');
            review.todoCoverage.missingTodos.forEach(todo => {
              bodyParts.push(`- **[${todo.priority.toUpperCase()}]** ${todo.title}`);
              bodyParts.push(`  - **Reason:** ${todo.reason}`);
              if (todo.suggestedFiles && todo.suggestedFiles.length > 0) {
                bodyParts.push(`  - **Files to check:** ${todo.suggestedFiles.join(', ')}`);
              }
              if (todo.description) {
                bodyParts.push(`  - **Description:** ${todo.description.substring(0, 200)}${todo.description.length > 200 ? '...' : ''}`);
              }
            });
            bodyParts.push('');
          }
        }

        // Add review sections
        bodyParts.push(
          '### Business Logic Review',
          review.businessLogicIssues.length > 0
            ? review.businessLogicIssues.map(issue => `- **${issue.severity.toUpperCase()}** in \`${issue.file}\` (line ${issue.line}): ${issue.description}`).join('\n')
            : '- ✅ No business logic issues found',
          '',
          '### Code Quality Review',
          review.codeQualityIssues.length > 0
            ? review.codeQualityIssues.map(issue => `- **${issue.severity.toUpperCase()}** in \`${issue.file}\` (line ${issue.line}): ${issue.description}`).join('\n')
            : '- ✅ Code quality is good',
          '',
          '### Security Review',
          review.securityIssues.length > 0
            ? review.securityIssues.map(issue => `- **${issue.severity.toUpperCase()}** in \`${issue.file}\` (line ${issue.line}): ${issue.description}`).join('\n')
            : '- ✅ No security issues found',
          '',
          '### Technical Review',
          review.technicalIssues.length > 0
            ? review.technicalIssues.map(issue => `- **${issue.severity.toUpperCase()}** in \`${issue.file}\` (line ${issue.line}): ${issue.description}`).join('\n')
            : '- ✅ No technical issues found',
          '',
          '### Recommendations',
          review.approved
            ? '- ✅ **Approved**: This PR looks good and can be merged.'
            : '- ⚠️ **Changes Requested**: Please address the issues above before merging.',
          '',
          '<!-- numrh-saas:command-run -->',
        );

        const body = review.reviewBody || bodyParts.join('\n');

        // Determine review event based on approval
        const reviewEvent = review.approved ? 'APPROVE' : 'REQUEST_CHANGES';

        // Agent should have submitted the review via GitHub MCP
        // Verify review was submitted by checking PR reviews
        const verificationResult = await verifyAgentReviewSubmission(
          repo,
          prNumber,
          agentStartTime
        );
        
        let reviewSubmitted = verificationResult.submitted;
        let reviewUrl = verificationResult.reviewUrl;
        let verifiedReviewEvent = verificationResult.reviewEvent || reviewEvent;

        // Fallback: If agent didn't submit review via MCP, submit it ourselves
        if (!reviewSubmitted) {
          console.warn(`⚠️  Agent did not submit review via MCP, submitting as fallback...`);
          console.warn(`   Diagnostic Information:`);
          console.warn(`   - Review verification: ${verificationResult.submitted ? 'submitted' : 'not submitted'}`);
          console.warn(`   - Review URL: ${verificationResult.reviewUrl || 'none'}`);
          console.warn(`   - Review event: ${verificationResult.reviewEvent || 'none'}`);
          console.warn(`   Possible causes:`);
          console.warn(`   1. MCP server not available to agent`);
          console.warn(`   2. Agent did not call pull_request_review_write MCP tool`);
          console.warn(`   3. Agent called tool but submission failed`);
          console.warn(`   4. Tool name mismatch between prompt and available tools`);
          console.warn(`   Recommendation: Run 'agent check-mcp' to verify MCP tool availability`);
          try {
            // Only send inline comments that exist in the PR diff (path + line) to avoid 422 "Path could not be resolved"
            let validComments = inlineComments;
            if (inlineComments.length > 0) {
              try {
                const lineMap = await getPRDiffLineMap(repo, prNumber);
                const normalizePath = (p: string) => (p || '').replace(/^\.\/+/, '').trim();
                validComments = inlineComments.filter((c) => {
                  const path = normalizePath(c.path);
                  const allowed = lineMap.get(path) ?? lineMap.get(c.path);
                  return allowed ? allowed.has(c.line) : false;
                });
                if (validComments.length < inlineComments.length) {
                  console.log(`ℹ️  Filtered fallback inline comments: ${inlineComments.length} → ${validComments.length} (valid in PR diff)`);
                }
              } catch (e) {
                console.warn(`⚠️  Could not validate inline comments against PR diff, submitting body-only: ${(e as Error).message}`);
                validComments = [];
              }
            }

            let fallbackResult = await githubService.submitPRReview(
              repo,
              prNumber,
              review.reviewBody || body,
              reviewEvent,
              validComments
            );

            // On 422 or no URL, retry with body-only (no inline comments)
            if (!fallbackResult.url && validComments.length > 0) {
              console.log(`ℹ️  Retrying fallback review with body-only (no inline comments)`);
              fallbackResult = await githubService.submitPRReview(
                repo,
                prNumber,
                review.reviewBody || body,
                reviewEvent,
                []
              );
            }

            if (fallbackResult.url) {
              reviewUrl = fallbackResult.url;
              reviewSubmitted = true;
              verifiedReviewEvent = reviewEvent;
              console.log(`✅ Fallback review submitted successfully: ${fallbackResult.url}`);
              console.log(`   Review ID: ${fallbackResult.id || 'unknown'}`);
            } else {
              console.error(`❌ Failed to submit fallback review - no URL returned`);
            }
          } catch (fallbackError: any) {
            const is422 = /422|Unprocessable|Path could not be resolved/i.test(String(fallbackError?.message || fallbackError?.stdout || ''));
            if (is422 && inlineComments.length > 0) {
              try {
                console.log(`ℹ️  Fallback failed with 422, retrying with body-only review`);
                const retryResult = await githubService.submitPRReview(
                  repo,
                  prNumber,
                  review.reviewBody || body,
                  reviewEvent,
                  []
                );
                if (retryResult.url) {
                  reviewUrl = retryResult.url;
                  reviewSubmitted = true;
                  verifiedReviewEvent = reviewEvent;
                  console.log(`✅ Fallback review (body-only) submitted successfully: ${retryResult.url}`);
                }
              } catch (retryErr: any) {
                console.error(`❌ Retry with body-only failed: ${retryErr.message}`);
              }
            }
            if (!reviewSubmitted) {
              console.error(`❌ Failed to submit fallback review: ${fallbackError.message}`);
              console.error(`   Stack: ${fallbackError.stack}`);
            }
          }
        }

        // Cleanup snapshot best-effort (use workspace path so correct git repo is used)
        await workspaceSnapshot.cleanup(snapshotPath, workspacePath);

        await commandRunService.markDone(workspacePath, commandKey, {
          url: reviewUrl,
          json: { 
            kind: 'pr_review', 
            prNumber, 
            reviewId: verificationResult.reviewId || (reviewSubmitted ? 'submitted_by_agent' : null), 
            approved: review.approved,
            submittedByAgent: reviewSubmitted
          },
        });

        if (reviewSubmitted && reviewUrl) {
          const submissionMethod = verificationResult.submitted ? 'by agent via GitHub MCP' : 'via fallback mechanism';
          await githubService.postComment(repo, issueNum, `✅ **Comprehensive review submitted (${verifiedReviewEvent})**\n\nSubmitted ${submissionMethod}.\n\n${reviewUrl}\n\n<!-- numrh-saas:command-run -->`);
        } else {
          await githubService.postComment(repo, issueNum, `⚠️ **Review completed but not submitted**\n\nThe agent has performed the review, but the review was not submitted to GitHub. Please check the logs for details.\n\n<!-- numrh-saas:command-run -->`);
        }
      } catch (error: any) {
        console.error('❌ Error in enhanced review, falling back to basic review:', error);
        // Fallback to basic review
        const review = await prReviewer.reviewPullRequest(repo, prNumber, snapshotPath);

        // Build inline review comments that map to actual PR diff lines
        let inlineComments: Array<{ path: string; line: number; body: string; side: 'RIGHT' }> = [];
        try {
          const lineMap = await getPRDiffLineMap(repo, prNumber);
          const candidates = (review.comments || [])
            .filter((c: any) => c?.path && typeof c.line === 'number' && c.line > 0 && typeof c.body === 'string' && c.body.trim().length > 0)
            .slice(0, 50);

          inlineComments = candidates
            .filter((c: any) => {
              const allowed = lineMap.get(c.path);
              return allowed ? allowed.has(c.line) : false;
            })
            .slice(0, 20)
            .map((c: any) => ({ path: c.path, line: c.line, body: c.body, side: 'RIGHT' as const }));
        } catch {
          // Non-fatal: fallback to body-only review
        }

        const body = [
          '## /review — Requested Changes',
          '',
          '**Why REQUEST_CHANGES:** This command always submits a `REQUEST_CHANGES` review. Blocking vs non-blocking items are separated below.',
          '',
          '### Blocking (must fix)',
          review.bugsFound?.length || review.comments?.length
            ? '- Address the errors/high-severity items listed below.'
            : '- No blockers detected by automated checks (still submitting REQUEST_CHANGES per policy).',
          '',
          '### Detailed review',
          review.summary || '(no summary)',
          '',
          '### Non-blocking (optional)',
          (review.suggestions || []).length ? (review.suggestions || []).map((s: string) => `- ${s}`).join('\n') : '- None.',
          '',
          '### Test plan',
          '- `yarn build`',
          '- Run relevant tests for changed areas',
          '',
          '<!-- numrh-saas:command-run -->',
        ].join('\n');

        // Try to include inline comments; if GitHub rejects, fallback to body-only.
        let submitted = await githubService.submitRequestChangesReview(repo, prNumber, body, inlineComments);
        if (!submitted.url && inlineComments.length > 0) {
          submitted = await githubService.submitRequestChangesReview(repo, prNumber, body, []);
        }

        // Cleanup snapshot best-effort (use workspace path so correct git repo is used)
        await workspaceSnapshot.cleanup(snapshotPath, workspacePath);

        await commandRunService.markDone(workspacePath, commandKey, {
          url: submitted.url,
          json: { kind: 'pr_review', prNumber, reviewId: submitted.id, approved: review.approved },
        });

        if (submitted.url) {
          await githubService.postComment(repo, issueNum, `✅ **Review submitted (REQUEST_CHANGES)**\n\n${submitted.url}\n\n<!-- numrh-saas:command-run -->`);
        } else {
          await githubService.postComment(repo, issueNum, `✅ **Review submitted (REQUEST_CHANGES)**\n\n(Review URL unavailable)\n\n<!-- numrh-saas:command-run -->`);
        }
      }
      return;
    }

    if (parsed.command === '/diff-summary') {
      if (!isPR) {
        await githubService.postComment(repo, issueNum, `⚠️ **/diff-summary is for PRs only**\n\n<!-- numrh-saas:command-run -->`);
        await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'diff-summary', skipped: true } });
        return;
      }
      const prNumber = issueNum;
      const summary = await getPRFilesSummary(repo, prNumber);
      const top = summary.files.slice(0, 25).map((f) => `- \`${f.filename}\` (${f.status}) +${f.additions} -${f.deletions}`).join('\n');
      const body = `## Diff summary\n\n- Files: **${summary.totalFiles}**\n- Additions: **${summary.totalAdditions}**\n- Deletions: **${summary.totalDeletions}**\n\n### Files (top)\n${top || '- (none)'}\n\n<!-- numrh-saas:command-run -->`;
      await githubService.postComment(repo, issueNum, body);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'diff-summary', totals: summary } });
      return;
    }

    if (parsed.command === '/check' || parsed.command === '/tests') {
      const extra = stripMentionAndCommand(comment.body || '');
      const wantsFull = /\bfull\b/i.test(extra);
      const mode =
        parsed.command === '/check' ? 'check' : wantsFull ? ('tests-full' as const) : ('tests-default' as const);

      let runPath = workspacePath;
      let cleanup = false;
      try {
        if (isPR) {
          runPath = await createPRCheckoutSnapshot(repo, issueNum, workspacePath);
          cleanup = true;
        } else {
          const resolved = await resolveSnapshotWorkspaceForIssue(repo, issueNum);
          runPath = resolved.workspacePath;
          cleanup = resolved.cleanupWorkspace;
        }

        const startedAt = Date.now();
        const result = await runAllowlistedChecks({
          cwd: runPath,
          mode,
          timeoutMs: 10 * 60 * 1000,
        });
        const durationMs = Date.now() - startedAt;

        const lines = [
          result.ok ? '✅ **Checks passed**' : '❌ **Checks failed**',
          '',
          `Command: \`${parsed.command}\`${parsed.command === '/tests' ? (wantsFull ? ' (full)' : ' (default)') : ''}`,
          `Workspace: \`${runPath.split('/').pop() || runPath}\``,
          `Duration: ${Math.round(durationMs / 1000)}s`,
          '',
          '### Output (truncated)',
          ...result.steps.flatMap((s) => [
            `#### ${s.ok ? '✅' : '❌'} ${s.label}`,
            '```',
            truncateForGitHub([s.stdout, s.stderr].filter(Boolean).join('\n\n'), 12000),
            '```',
          ]),
          '',
          '<!-- numrh-saas:command-run -->',
        ];

        await githubService.postComment(repo, issueNum, truncateForGitHub(lines.join('\n')));
        if (result.ok) {
          await commandRunService.markDone(workspacePath, commandKey, {
            url: null,
            json: { kind: parsed.command.slice(1), ok: true, mode, durationMs },
          });
        } else {
          await commandRunService.markFailed(workspacePath, commandKey, { message: `${parsed.command} failed`, details: { mode, durationMs } });
        }
        return;
      } finally {
        if (cleanup && runPath && runPath !== workspacePath) {
          await workspaceSnapshot.cleanup(runPath, workspacePath);
        }
      }
    }

    if (parsed.command === '/refactor') {
      const extra = stripMentionAndCommand(comment.body || '');

      // PR: resolve linked issue for session resume / workflow start.
      if (isPR) {
        const prNumber = issueNum;
        const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
        const prInfo = JSON.parse(prView.stdout || '{}');
        const prBody = String(prInfo.body || '');
        const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
        const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

        if (!linkedIssue) {
          await githubService.postComment(
            repo,
            issueNum,
            `⚠️ **/refactor needs a linked issue**\n\nI couldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`@numrh-saas /refactor\` on the issue.\n\n<!-- numrh-saas:command-run -->`
          );
          await commandRunService.markDone(workspacePath, commandKey, {
            url: null,
            json: { kind: 'refactor', skipped: true, reason: 'no_linked_issue', prNumber },
          });
          return;
        }

        const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
        if (sessionInfo?.snapshotWorkspacePath) {
          const prompt = [
            'Refactor the code to improve quality and maintainability.',
            'Do not change behavior unless necessary.',
            extra ? `Extra instructions from user comment:\n${extra}` : '',
          ]
            .filter(Boolean)
            .join('\n');

          const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
            resumeSessionId: sessionInfo.sessionId,
            timeout: 10 * 60 * 1000,
          });

          const startedAt = Date.now();
          const check = await runAllowlistedChecks({
            cwd: sessionInfo.snapshotWorkspacePath,
            mode: 'check',
            timeoutMs: 10 * 60 * 1000,
          });
          const durationMs = Date.now() - startedAt;

          const body = [
            '🧹 **Refactor**',
            '',
            truncateForGitHub(responseText, 20000),
            '',
            check.ok ? '✅ **Post-refactor check passed (`yarn build`)**' : '❌ **Post-refactor check failed (`yarn build`)**',
            '',
            '```',
            truncateForGitHub(
              check.steps.map((s) => `[${s.ok ? 'OK' : 'FAIL'}] ${s.label}\n${[s.stdout, s.stderr].filter(Boolean).join('\n\n')}`).join('\n\n'),
              12000
            ),
            '```',
            '',
            '<!-- numrh-saas:command-run -->',
          ].join('\n');

          await githubService.postComment(repo, issueNum, truncateForGitHub(body));
          if (check.ok) {
            await commandRunService.markDone(workspacePath, commandKey, {
              url: null,
              json: { kind: 'refactor', ok: true, linkedIssue, prNumber, durationMs },
            });
          } else {
            await commandRunService.markFailed(workspacePath, commandKey, { message: '/refactor check failed', details: { linkedIssue, prNumber, durationMs } });
          }
          return;
        }

        const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
        const issueInfo = JSON.parse(issueView.stdout || '{}');
        const prompt = [
          `Refactor and improve code quality for Issue #${linkedIssue} (triggered from PR #${prNumber}).`,
          '',
          `Issue Title: ${String(issueInfo.title || `Issue #${linkedIssue}`)}`,
          issueInfo.url ? `Issue URL: ${String(issueInfo.url)}` : '',
          issueInfo.body ? `Issue Description:\n${String(issueInfo.body)}` : 'Issue Description: (empty)',
          extra ? `Extra instructions from user comment:\n${extra}` : '',
          '',
          'After making changes, run `yarn build`.',
        ]
          .filter(Boolean)
          .join('\n');

        const workflowId = await startAgentWorkflowForIssue(repo, linkedIssue, issueInfo, prompt, '/refactor', workspacePath);
        await githubService.postComment(
          repo,
          issueNum,
          `🤖 **Refactor started**\n\nLinked Issue: #${linkedIssue}\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`
        );
        await commandRunService.markDone(workspacePath, commandKey, {
          url: null,
          json: { kind: 'refactor', workflowId, linkedIssue, prNumber },
        });
        return;
      }

      const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
      if (sessionInfo?.snapshotWorkspacePath) {
        const prompt = [
          'Refactor the code to improve quality and maintainability.',
          'Do not change behavior unless necessary.',
          extra ? `Extra instructions from user comment:\n${extra}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
          resumeSessionId: sessionInfo.sessionId,
          timeout: 10 * 60 * 1000,
        });

        const startedAt = Date.now();
        const check = await runAllowlistedChecks({
          cwd: sessionInfo.snapshotWorkspacePath,
          mode: 'check',
          timeoutMs: 10 * 60 * 1000,
        });
        const durationMs = Date.now() - startedAt;

        const body = [
          '🧹 **Refactor**',
          '',
          truncateForGitHub(responseText, 20000),
          '',
          check.ok ? '✅ **Post-refactor check passed (`yarn build`)**' : '❌ **Post-refactor check failed (`yarn build`)**',
          '',
          '```',
          truncateForGitHub(
            check.steps.map((s) => `[${s.ok ? 'OK' : 'FAIL'}] ${s.label}\n${[s.stdout, s.stderr].filter(Boolean).join('\n\n')}`).join('\n\n'),
            12000
          ),
          '```',
          '',
          '<!-- numrh-saas:command-run -->',
        ].join('\n');

        await githubService.postComment(repo, issueNum, truncateForGitHub(body));
        if (check.ok) {
          await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', ok: true, durationMs } });
        } else {
          await commandRunService.markFailed(workspacePath, commandKey, { message: '/refactor check failed', details: { durationMs } });
        }
        return;
      }

      const details = await getIssueDetailsForPrompt(repo, issueNum);
      const prompt = [
        `Refactor and improve code quality for Issue #${issueNum}.`,
        '',
        `Title: ${details.title}`,
        details.url ? `URL: ${details.url}` : '',
        details.body ? `Description:\n${details.body}` : 'Description: (empty)',
        extra ? `Extra instructions from user comment:\n${extra}` : '',
        '',
        'After making changes, run `yarn build`.',
      ]
        .filter(Boolean)
        .join('\n');

      const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, prompt, '/refactor', workspacePath);
      await githubService.postComment(
        repo,
        issueNum,
        `🤖 **Refactor started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', workflowId, issueNumber: issueNum } });
      return;
    }

    if (parsed.command === '/lint') {
      const { createTemporalClient } = await import('./temporal/client.js');
      const { getTemporalConfig } = await import('./config/temporal.config.js');
      const { lintWorkflow } = await import('./temporal/workflows/lint.workflow.js');

      const temporalClient = await createTemporalClient();
      const temporalCfg = getTemporalConfig();
      const workflowId = `lint-${repo.replace('/', '_')}-${issueNum}-${Date.now()}`;

      await temporalClient.workflow.start(lintWorkflow, {
        taskQueue: temporalCfg.taskQueue,
        workflowId,
        args: [{
          repo,
          issueNum,
          workspacePath,
          isPR,
        }],
      });

      await githubService.postComment(
        repo,
        issueNum,
        `🔍 **Lint started**\n\nWorkflow ID: \`${workflowId}\`\n\nResults will be posted when the run finishes.\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markDone(workspacePath, commandKey, {
        url: null,
        json: { kind: 'lint', workflowId },
      });
      return;
    }

    if (parsed.command === '/security') {
      if (!isPR) {
        await githubService.postComment(repo, issueNum, `⚠️ **/security is for PRs only**\n\n<!-- numrh-saas:command-run -->`);
        await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'security', skipped: true } });
        return;
      }
      const prNumber = issueNum;
      const snapshotPath = await createPRCheckoutSnapshot(repo, prNumber, workspacePath);
      const review = await prReviewer.reviewPullRequest(repo, prNumber, snapshotPath);
      await workspaceSnapshot.cleanup(snapshotPath, workspacePath);
      const body = `## Security review (REQUEST_CHANGES)\n\n${review.summary || '(no summary)'}\n\n<!-- numrh-saas:command-run -->`;
      const submitted = await githubService.submitRequestChangesReview(repo, prNumber, body, []);
      await commandRunService.markDone(workspacePath, commandKey, { url: submitted.url, json: { kind: 'security_review', prNumber } });
      await githubService.postComment(repo, issueNum, `✅ **Security review submitted**\n\n${submitted.url || '(URL unavailable)'}\n\n<!-- numrh-saas:command-run -->`);
      return;
    }

    if (parsed.command === '/scope' || parsed.command === '/explain' || parsed.command === '/summarize' || parsed.command === '/closeout') {
      // Use the agent to generate rich natural-language output.
      const prompt = (() => {
        if (parsed.command === '/scope') return `Provide the minimal change scope for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}. List impacted files/areas and a rollback strategy.`;
        if (parsed.command === '/explain') return `Explain how the current implementation works for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}. Reference key modules and flows briefly.`;
        if (parsed.command === '/summarize') return `Summarize the thread for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`} into requirements, acceptance criteria, and open questions.`;
        return `Write closeout notes for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}: summary, risk, and verification checklist.`;
      })();

      let runPath = workspacePath;
      let cleanup = false;
      let resumeSessionId: string | undefined;

      if (isPR) {
        const prNumber = issueNum;
        const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
        const prInfo = JSON.parse(prView.stdout || '{}');
        const prBody = String(prInfo.body || '');
        const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
        const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;
        if (linkedIssue) {
          const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
          if (sessionInfo?.snapshotWorkspacePath) {
            runPath = sessionInfo.snapshotWorkspacePath;
            resumeSessionId = sessionInfo.sessionId ?? undefined;
          }
        }
        if (runPath === workspacePath) {
          runPath = await createPRCheckoutSnapshot(repo, prNumber, workspacePath);
          cleanup = true;
        }
      } else {
        const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
        if (sessionInfo?.snapshotWorkspacePath) {
          runPath = sessionInfo.snapshotWorkspacePath;
          resumeSessionId = sessionInfo.sessionId ?? undefined;
        }
      }

      try {
        const responseText = await agentService.spawnAgentAndCollectResponse(prompt, runPath, {
          timeout: 10 * 60 * 1000,
          resumeSessionId,
        });

        await githubService.postComment(repo, issueNum, `${responseText.substring(0, 50000)}\n\n<!-- numrh-saas:command-run -->`);
        await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: parsed.command.slice(1) } });
      } finally {
        if (cleanup && runPath && runPath !== workspacePath) {
          await workspaceSnapshot.cleanup(runPath, workspacePath);
        }
      }
      return;
    }

    if (parsed.command === '/fix') {
      // If this is a PR, try to find linked issue number from PR body; otherwise start workflow for this issue.
      if (isPR) {
        const prNumber = issueNum;
        const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
        const prInfo = JSON.parse(prView.stdout || '{}');
        const prBody = String(prInfo.body || '');
        const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
        const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

        if (linkedIssue) {
          const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
          const issueInfo = JSON.parse(issueView.stdout || '{}');
          const workflowId = await startAgentWorkflowForIssue(repo, linkedIssue, issueInfo, undefined, '/fix', workspacePath);
          await githubService.postComment(
            repo,
            issueNum,
            `🤖 **Fix started**\n\nLinked Issue: #${linkedIssue}\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`
          );
          await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', workflowId, linkedIssue } });
          return;
        }

        await githubService.postComment(
          repo,
          issueNum,
          `⚠️ **Fix requested**\n\nI couldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`@numrh-saas /fix\` on the issue.\n\n<!-- numrh-saas:command-run -->`
        );
        await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', skipped: true, reason: 'no_linked_issue' } });
        return;
      }

      const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, undefined, '/fix', workspacePath);
      await githubService.postComment(repo, issueNum, `🤖 **Fix started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', workflowId } });
      return;
    }

    if (parsed.command === '/commit-push') {
      const commitMessage = stripMentionAndCommand(comment.body || '').trim();
      
      if (!commitMessage) {
        await githubService.postComment(
          repo,
          issueNum,
          `⚠️ **Commit message required**\n\nPlease provide a commit message after the command:\n\`@numrh-saas /commit-push Your commit message here\`\n\n<!-- numrh-saas:command-run -->`
        );
        await commandRunService.markDone(workspacePath, commandKey, {
          url: null,
          json: { kind: 'commit-push', skipped: true, reason: 'no_commit_message' },
        });
        return;
      }

      // Determine workspace path
      let runPath = workspacePath;
      let cleanup = false;

      if (isPR) {
        // For PRs: use PR checkout snapshot or session snapshot
        const prNumber = issueNum;
        const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url,headRefName`);
        const prInfo = JSON.parse(prView.stdout || '{}');
        const prBody = String(prInfo.body || '');
        const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
        const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

        // Prefer resuming from an existing linked-issue session if available
        if (linkedIssue) {
          const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
          if (sessionInfo?.snapshotWorkspacePath) {
            runPath = sessionInfo.snapshotWorkspacePath;
          }
        }

        // Fallback: use PR checkout snapshot
        if (runPath === workspacePath) {
          runPath = await createPRCheckoutSnapshot(repo, prNumber, workspacePath);
          cleanup = true;
        }
      } else {
        // For Issues: use session snapshot or create temporary snapshot
        const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
        if (sessionInfo?.snapshotWorkspacePath) {
          runPath = sessionInfo.snapshotWorkspacePath;
        } else {
          // Create temporary snapshot for issue
          const resolved = await resolveSnapshotWorkspaceForIssue(repo, issueNum);
          runPath = resolved.workspacePath;
          cleanup = resolved.cleanupWorkspace;
        }
      }

      try {
        // Check if directory is a git repository
        try {
          await execCommand(`cd ${escapeShell(runPath)} && git rev-parse --git-dir > /dev/null 2>&1`);
        } catch {
          await githubService.postComment(
            repo,
            issueNum,
            `❌ **Not a git repository**\n\nThe workspace path is not a git repository: \`${runPath}\`\n\n<!-- numrh-saas:command-run -->`
          );
          await commandRunService.markFailed(workspacePath, commandKey, {
            message: 'Not a git repository',
            details: { runPath },
          });
          return;
        }

        // Check if there are changes to commit
        const statusResult = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
        if (!statusResult.stdout.trim()) {
          await githubService.postComment(
            repo,
            issueNum,
            `ℹ️ **No changes to commit**\n\nThere are no uncommitted changes in the workspace.\n\n<!-- numrh-saas:command-run -->`
          );
          await commandRunService.markDone(workspacePath, commandKey, {
            url: null,
            json: { kind: 'commit-push', skipped: true, reason: 'no_changes' },
          });
          return;
        }

        // Stage all changes
        console.log(`📋 Staging all changes in ${runPath}...`);
        await execCommand(`cd ${escapeShell(runPath)} && git add -A`);

        // Verify there are changes after staging
        const statusAfterStage = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
        if (!statusAfterStage.stdout.trim()) {
          await githubService.postComment(
            repo,
            issueNum,
            `ℹ️ **No changes to commit**\n\nNo changes were staged for commit.\n\n<!-- numrh-saas:command-run -->`
          );
          await commandRunService.markDone(workspacePath, commandKey, {
            url: null,
            json: { kind: 'commit-push', skipped: true, reason: 'no_changes_after_stage' },
          });
          return;
        }

        // Commit with message
        console.log(`💾 Committing changes: ${commitMessage}`);
        await execCommand(`cd ${escapeShell(runPath)} && git commit -m ${escapeShell(commitMessage)}`);

        // Get current branch name
        const branchResult = await execCommand(`cd ${escapeShell(runPath)} && git rev-parse --abbrev-ref HEAD`);
        const branchName = branchResult.stdout.trim();

        if (!branchName) {
          throw new Error('Could not determine current branch name');
        }

        // Ensure origin remote is configured (with token for auth when set)
        try {
          await execCommand(`cd ${escapeShell(runPath)} && git remote get-url origin`);
        } catch {
          const remoteUrl = buildGitRemoteUrl(repo, config.githubToken);
          await execCommand(
            `cd ${escapeShell(runPath)} && git remote add origin ${escapeShell(remoteUrl)} || git remote set-url origin ${escapeShell(remoteUrl)}`
          );
        }

        // Push to origin
        console.log(`📤 Pushing to origin/${branchName}...`);
        try {
          await execCommand(`cd ${escapeShell(runPath)} && git push origin ${escapeShell(branchName)}`);
        } catch (pushError: any) {
          const pushErrorMsg = pushError instanceof Error ? pushError.message : String(pushError);
          await githubService.postComment(
            repo,
            issueNum,
            `❌ **Push failed**\n\nError: ${pushErrorMsg}\n\nBranch: \`${branchName}\`\n\nThis could be due to:\n- Authentication issues\n- Branch conflicts\n- Network problems\n\n<!-- numrh-saas:command-run -->`
          );
          await commandRunService.markFailed(workspacePath, commandKey, {
            message: 'Push failed',
            details: { branchName, error: pushErrorMsg },
          });
          return;
        }

        // Success - post comment
        const successMessage = `✅ **Commit and push successful**\n\n- **Commit message:** \`${commitMessage}\`\n- **Branch:** \`${branchName}\`\n- **Workspace:** \`${runPath.split('/').pop() || runPath}\``;
        await githubService.postComment(repo, issueNum, `${successMessage}\n\n<!-- numrh-saas:command-run -->`);
        await commandRunService.markDone(workspacePath, commandKey, {
          url: null,
          json: { kind: 'commit-push', branchName, commitMessage, success: true },
        });
      } catch (err: any) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        await githubService.postComment(
          repo,
          issueNum,
          `❌ **Commit-push failed**\n\nError: ${errorMsg}\n\nWorkspace: \`${runPath}\`\n\n<!-- numrh-saas:command-run -->`
        );
        await commandRunService.markFailed(workspacePath, commandKey, {
          message: errorMsg,
          details: { runPath },
        });
      } finally {
        if (cleanup && runPath && runPath !== workspacePath) {
          await workspaceSnapshot.cleanup(runPath, workspacePath);
        }
      }
      return;
    }
  } catch (err: any) {
    const message = err instanceof Error ? err.message : String(err);
    await commandRunService.markFailed(workspacePath, commandKey, { message });
    await githubService.postComment(
      repo,
      issueNum,
      `❌ **Command failed**\n\nCommand: \`${parsed.command}\`\nError: ${message}\n\n<!-- numrh-saas:command-run -->`
    );
  }
}

// Note: Express app setup has been moved to src/server.ts
// This file now only contains webhook handler functions

/**
 * Handle new issue opened event
 */
async function handleIssueOpened(repo: string, issueNum: number, issue: any): Promise<void> {
  console.log(`🆕 Issue #${issueNum} opened. Initializing new Agent session...`);
  console.log(`📋 Repository: ${repo}`);
  console.log(`📋 Issue Title: ${issue.title}`);
  console.log(`📋 Issue Body: ${issue.body?.substring(0, 100) || '(empty)'}...`);

  // Verify workspace exists
  const workspaceExists = await workspaceSnapshot.verifyWorkspacePath();
  if (!workspaceExists) {
    console.warn(`⚠️ Original workspace path may not exist: ${config.workspacePath}`);
  }

  const prompt = `Task: ${issue.title}\nContext: ${issue.body || ''}`;

  try {
    console.log(`📝 Executing agent with prompt`);
    console.log(`📂 Creating snapshot workspace first (original repo will not be modified)`);

    // Create snapshot workspace FIRST before spawning agent
    // This ensures agent never touches the original repo
    console.log(`📸 Creating snapshot workspace BEFORE spawning agent...`);
    console.log(`📸 Source repo: ${config.workspacePath}`);
    
    const tempSnapshotPath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);
    console.log(`✅ Temporary snapshot created: ${tempSnapshotPath}`);
    
    // CRITICAL: Verify snapshot actually exists and has files
    try {
      const { promises: fs } = await import('fs');
      const snapshotExists = await fs.access(tempSnapshotPath).then(() => true).catch(() => false);
      if (!snapshotExists) {
        throw new Error(`CRITICAL: Snapshot was not created! Path does not exist: ${tempSnapshotPath}`);
      }
      
      // Check if snapshot has content (at least some files)
      const files = await fs.readdir(tempSnapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: Snapshot is empty! No files copied to: ${tempSnapshotPath}`);
      }
      console.log(`✅ Snapshot verified: ${files.length} items in snapshot`);
    } catch (e) {
      console.error(`❌ Snapshot verification failed: ${e}`);
      throw e;
    }
    
    console.log(`🔐 Agent will run in snapshot, NOT in original repo: ${config.workspacePath}`);

    // Verify snapshot was created and is different from original
    if (tempSnapshotPath === config.workspacePath) {
      throw new Error('CRITICAL: Snapshot path equals original workspace path! This would modify the original repo!');
    }
    
    // Final verification: snapshot path must be in snapshots directory
    if (!tempSnapshotPath.includes('workspace-snapshots')) {
      console.warn(`⚠️ WARNING: Snapshot path is not in snapshots directory: ${tempSnapshotPath}`);
    }

    // Now spawn agent in the snapshot workspace (not original repo!)
    // The agent's cwd will be set to tempSnapshotPath, so it can only modify files in snapshot
    const { sessionId, process } = await agentService.spawnAgent(prompt, tempSnapshotPath, {
      onSessionId: async (sid) => {
        try {
          // Rename snapshot to include session ID
          const snapshotPath = await workspaceSnapshot.renameSnapshot(tempSnapshotPath, repo, issueNum, sid);
          console.log(`📸 Snapshot renamed with session ID: ${snapshotPath}`);

          // Save session with snapshot path
          await sessionManager.saveSession(repo, issueNum, sid, snapshotPath);
          console.log(`💾 Session ${sid} saved for ${repo}#${issueNum}`);
          console.log(`📸 Snapshot workspace: ${snapshotPath}`);

          // Verify
          const verifySid = await sessionManager.getSessionId(repo, issueNum);
          if (verifySid !== sid) {
            console.error(`❌ Session verification failed! Expected ${sid}, got ${verifySid}`);
          } else {
            console.log(`✅ Session verification passed for ${repo}#${issueNum}`);
          }

          const workspaceName = snapshotPath.split('/').pop() || 'workspace';
          console.log(`✅ Workspace running for session ${sid} in snapshot: ${workspaceName}`);
          const reply = `🤖 **Agent Started** in snapshot workspace \`${workspaceName}\`\nSession ID: \`${sid}\`\n\n✅ Workspace is running and ready (original repo is not modified). I have started working on this. You can reply here to give me more instructions!`;

          await githubService.postComment(repo, issueNum, reply);
        } catch (err) {
          console.error('❌ Error handling session:', err);
          await githubService.postErrorComment(repo, issueNum, err as Error);
        }
      },
      onError: async (error) => {
        await githubService.postErrorComment(repo, issueNum, error);
      },
    });

    // If session ID wasn't found in stream, try to get it from process exit
    if (!sessionId) {
      // Wait a bit for process to potentially output session ID
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Try to extract from any output or check if process is still running
      if (process.killed || process.exitCode !== null) {
        // Clean up temp snapshot if we couldn't get session ID
        await workspaceSnapshot.cleanup(tempSnapshotPath);
        throw new Error('No session_id found in agent output');
      }
    } else {
      // If we got session ID but rename didn't happen (shouldn't happen, but safety)
      // The onSessionId callback should have handled it, but just in case
      console.log(`✅ Agent running in snapshot workspace: ${tempSnapshotPath}`);
    }
  } catch (e: any) {
    console.error('❌ Error starting agent:', e);
    const errorMsg = e instanceof Error ? e.message : String(e);
    const errorDetails = e.stderr ? `\n\nError details:\n\`\`\`\n${e.stderr.substring(0, 500)}\n\`\`\`` : '';

    await githubService.postComment(
      repo,
      issueNum,
      `❌ **Error starting agent:**\n\n${errorMsg}${errorDetails}\n\nPlease check the server logs for more details.`
    );
  }
}

/**
 * Handle new comment added event
 */
export async function handleIssueComment(repo: string, issueNum: number, comment: any, providedWorkspacePath?: string): Promise<void> {
  console.log(`📥 Received comment event for ${repo}#${issueNum}`);
  console.log(`👤 Comment author: ${comment.user?.login || 'unknown'} (type: ${comment.user?.type || 'unknown'})`);
  console.log(`💬 Comment preview: ${(comment.body || '').substring(0, 100)}...`);

  // Prevent infinite loops (Don't respond to bots or our own ID tags)
  if (!comment) {
    console.log(`⏭️ Skipping: No comment object`);
    return;
  }

  // Check if comment is from a bot (more specific checks)
  const userLogin = comment.user?.login || '';
  const userType = comment.user?.type || '';
  
  const isBot = userType === 'Bot' ||
                userLogin.includes('[bot]') ||
                userLogin.endsWith('[bot]') ||
                userLogin === 'github-actions[bot]' ||
                userLogin === 'dependabot[bot]';

  // Skip comments from the app/bot user (optional: set GITHUB_BOT_USERNAME to the GitHub login used by the app)
  if (process.env.GITHUB_BOT_USERNAME && userLogin === process.env.GITHUB_BOT_USERNAME) {
    console.log(`⏭️ Skipping comment from bot user: ${userLogin}`);
    return;
  }

  // Also skip our own comments with session IDs (more specific)
  const commentBody = comment.body || '';
  // Hard stop: any comment with our command-run marker is a system comment and must never be re-processed.
  // This prevents feedback loops where markdown like `Command: \`/fix\`` is sent back into shell execution.
  if (commentBody.includes('<!-- numrh-saas:command-run -->')) {
    console.log(`⏭️ Skipping our own comment (command-run marker)`);
    return;
  }

  const isOurComment = commentBody.includes('CURSOR_SID:') ||
                       (commentBody.includes('Session ID:') && commentBody.includes('Agent Started')) ||
                       (commentBody.includes('Agent Started') && commentBody.includes('snapshot workspace')) ||
                       (commentBody.includes('Agent Update:') && commentBody.includes('🤖')) ||
                       commentBody.startsWith('⏳ **Processing**') ||
                       commentBody.startsWith('ℹ️ **Already processed**') ||
                       (commentBody.includes('Pull Request Created!') && commentBody.includes('Draft PR')) ||
                       commentBody.includes('⚠️ **Cannot create PR') ||
                       commentBody.includes('✅ **Pull Request Created!') ||
                       commentBody.includes('🔗 **Pull Request Created') ||
                       commentBody.includes('❌ **Error') ||
                       commentBody.includes('ℹ️ **No changes to create PR') ||
                       (commentBody.includes('**Error') && commentBody.includes('processing comment')) ||
                       commentBody.includes('Planning Complete');

  if (isBot) {
    console.log(`⏭️ Skipping bot comment from: ${userLogin} (type: ${userType})`);
    return;
  }

  if (isOurComment) {
    console.log(`⏭️ Skipping our own comment (contains agent markers)`);
    return;
  }

  // Mention-commands are handled by handleMentionCommandFromIssueComment.
  // Prevent falling through to the generic agent chat handler (which can treat "/implement" etc as shell tokens).
  const mentionCmd = parseMentionCommand(comment.body);
  if (mentionCmd) {
    console.log(`⏭️ Skipping agent chat; mention-command detected: ${mentionCmd.command}`);
    return;
  }

  console.log(`✅ Processing comment from: ${userLogin}`);
  console.log(`💬 New comment on #${issueNum}. Processing...`);

  // Check if user explicitly requested PR creation or other actions
  const commentText = comment.body?.toLowerCase() || '';
  const explicitPRRequest = commentText.includes('create pr') || 
                           commentText.includes('create pull request') ||
                           commentText.includes('make pr') ||
                           commentText.includes('open pr');
  
  // Legacy keyword-based PR review is disabled.
  // Reviews should be triggered only via explicit mention commands: @numrh-saas /review
  
  // Check for feature implementation request only when user explicitly mentioned the bot (avoids plan comment triggering implementation)
  const hasExplicitMention = commentText.includes('@numrh-saas');
  const implementRequest = hasExplicitMention &&
                          (commentText.includes('implement') ||
                           commentText.includes('add feature') ||
                           commentText.includes('build feature'));
  
  // Check for bug fix request only when user explicitly mentioned the bot
  const fixBugRequest = hasExplicitMention &&
                        (commentText.includes('fix bug') ||
                         commentText.includes('fix issue') ||
                         commentText.includes('debug'));

  try {
    // Get session ID from storage
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);

    if (!sessionInfo) {
      console.log(`⚠️ No session found for ${repo}#${issueNum}. Starting fresh.`);
      const allSessions = await sessionManager.loadSessions();
      console.log(`📊 All sessions in file: ${JSON.stringify(Object.keys(allSessions))}`);
    } else {
      console.log(`✅ Found session ${sessionInfo.sessionId} for ${repo}#${issueNum}`);
    }

    // Always run agent work in a snapshot workspace (never the original repo).
    // Use provided workspace from webhook URL when available, then session snapshot, then create temp.
    let workspacePath = providedWorkspacePath || sessionInfo?.snapshotWorkspacePath || null;
    if (workspacePath) {
      console.log(`📸 Using snapshot workspace: ${workspacePath}`);
      console.log(`✅ Original repo is protected - all changes happen in snapshot`);
    } else {
      console.log(`📸 No snapshot found; creating a temporary snapshot for safety...`);
      const tempSnapshotPath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);
      workspacePath = tempSnapshotPath;
      console.log(`✅ Temporary snapshot created: ${workspacePath}`);
    }

    // Handle explicit PR creation request
    if (explicitPRRequest) {
      console.log(`🔍 Explicit PR creation requested. Creating draft PR...`);
      
      try {
        const prInfo = await githubService.createDraftPullRequest(
          repo,
          issueNum,
          workspacePath,
          {
            title: `[Draft] Fix for issue #${issueNum}`,
          }
        );
        
        if (prInfo) {
          await githubService.postComment(
            repo,
            issueNum,
            `✅ **Pull Request Created!**\n\nDraft PR #${prInfo.number} has been created: ${prInfo.url}\n\nThe PR is linked to this issue and ready for review.`
          );
          return; // Don't process as regular comment if it was just a PR request
        } else {
          await githubService.postComment(
            repo,
            issueNum,
            `ℹ️ **No changes to create PR**\n\nThere are no uncommitted changes in the workspace. Make some changes first, then request a PR.`
          );
          return;
        }
      } catch (prError: any) {
        console.error('❌ Error creating PR:', prError);
        await githubService.postErrorComment(repo, issueNum, prError);
        return;
      }
    }

    // NOTE: PR reviews are handled by handleMentionCommandFromIssueComment (mention commands).

    // Handle feature implementation request
    if (implementRequest && sessionInfo?.snapshotWorkspacePath) {
      const implementationPrompt = `Implement the following feature:\n\n${comment.body}\n\nPlease implement this feature following best practices.`;
      
      const responseText = await agentService.spawnAgentAndCollectResponse(implementationPrompt, workspacePath, {
        resumeSessionId: sessionInfo?.sessionId,
        timeout: 10 * 60 * 1000, // 10 minutes for implementation
      });

      await githubService.postComment(
        repo,
        issueNum,
        `🚀 **Feature Implementation Update:**\n\n${responseText.substring(0, 5000)}`
      );
      return;
    }

    // Handle bug fix request
    if (fixBugRequest && sessionInfo?.snapshotWorkspacePath) {
      const fixPrompt = `Fix the following bug/issue:\n\n${comment.body}\n\nPlease identify and fix the bug, then explain what was wrong and how you fixed it.`;
      
      const responseText = await agentService.spawnAgentAndCollectResponse(fixPrompt, workspacePath, {
        resumeSessionId: sessionInfo?.sessionId,
        timeout: 10 * 60 * 1000, // 10 minutes for bug fixing
      });

      await githubService.postComment(
        repo,
        issueNum,
        `🐛 **Bug Fix Update:**\n\n${responseText.substring(0, 5000)}`
      );
      return;
    }

    // Spawn agent and collect response
    const responseText = await agentService.spawnAgentAndCollectResponse(comment.body, workspacePath, {
      resumeSessionId: sessionInfo?.sessionId,
      timeout: 5 * 60 * 1000, // 5 minutes
    });

    if (!responseText || !responseText.trim()) {
      throw new Error('Agent returned empty response');
    }

    // If this was a new session, create snapshot and save it
    if (!sessionInfo) {
      // Try to extract session ID from output (some agents might include it)
      const sessionMatch = responseText.match(/session[_\s-]?id[:\s]+([a-zA-Z0-9-]+)/i);
      if (sessionMatch && sessionMatch[1]) {
        const newSid = sessionMatch[1];
        // Create snapshot workspace for new session
        const snapshotPath = await workspaceSnapshot.createSnapshot(repo, issueNum, newSid);
        await sessionManager.saveSession(repo, issueNum, newSid, snapshotPath);
        console.log(`💾 Saved new session ${newSid} for ${repo}#${issueNum} from agent output`);
        console.log(`📸 Snapshot workspace created: ${snapshotPath}`);
      } else {
        console.log(`⚠️ Could not extract session ID from agent output for ${repo}#${issueNum}`);
      }
    }

    // Truncate response if it's too long for a single GitHub comment
    const maxLength = 50000;
    let briefResponse = responseText.trim();
    console.log(`📤 Agent response length: ${briefResponse.length}`);
    if (briefResponse.length > maxLength) {
      briefResponse =
        briefResponse.substring(0, maxLength) +
        `\n\n... (truncated, ${responseText.length - maxLength} more characters)`;
    }

    const reply = `🤖 **Agent Update:**\n\n${briefResponse}`;
    console.log(`📝 Posting response to GitHub (${briefResponse.length} chars)`);
    await githubService.postComment(repo, issueNum, reply);
    console.log(`✅ Posted agent response to Issue #${issueNum}`);

    // Intelligent PR creation: Check if agent response or user comment indicates PR should be created
    const shouldCreatePR = githubService.shouldCreatePR(responseText, comment.body);
    if (shouldCreatePR && sessionInfo?.snapshotWorkspacePath) {
      console.log(`🔍 Detected PR creation request. Creating draft PR...`);
      try {
        const prInfo = await githubService.createDraftPullRequest(
          repo,
          issueNum,
          sessionInfo.snapshotWorkspacePath,
          {
            title: `[Draft] Fix for issue #${issueNum}`,
          }
        );
        
        if (prInfo) {
          console.log(`✅ Draft PR created: ${prInfo.url}`);
        } else {
          console.log(`ℹ️ PR creation skipped (no changes or PR already exists)`);
        }
      } catch (prError: any) {
        console.error('❌ Error creating PR (non-fatal):', prError);
        // Don't fail the whole process if PR creation fails
        await githubService.postComment(
          repo,
          issueNum,
          `⚠️ **Note:** Could not create pull request automatically. Error: ${prError.message}\n\nYou can create a PR manually from the snapshot workspace.`
        );
      }
    }
  } catch (err: any) {
    console.error('❌ Error processing comment:', err);
    const errorMsg = err instanceof Error ? err.message : String(err);
    const errorDetails = err.stderr ? `\n\nError details:\n\`\`\`\n${err.stderr.substring(0, 500)}\n\`\`\`` : '';
    const stdoutPreview = err.stdout ? `\n\nOutput preview:\n\`\`\`\n${err.stdout.substring(0, 200)}\n\`\`\`` : '';

    await githubService.postComment(
      repo,
      issueNum,
      `❌ **Error processing comment:**\n\n${errorMsg}${errorDetails}${stdoutPreview}\n\nPlease check the server logs for more details.`
    );
  }
}

/**
 * Handle pull request events
 */
export async function handlePullRequest(repo: string, pr: any, action: string, providedWorkspacePath?: string): Promise<void> {
  console.log(`🔀 PR #${pr.number} - Action: ${action}`);
  console.log(`📋 PR Title: ${pr.title}`);
  console.log(`📋 PR State: ${pr.state}`);

  try {
    // Try to find associated issue from PR body or title
    const prBody = pr.body || '';
    const issueMatch = prBody.match(/issue\s*#?(\d+)|fixes?\s*#?(\d+)|closes?\s*#?(\d+)/i);
    const issueNum = issueMatch ? parseInt(issueMatch[1] || issueMatch[2] || issueMatch[3], 10) : null;
    
    // Get snapshot workspace (use PR number if no issue found)
    const identifier = issueNum || pr.number;
    const sessionInfo = issueNum ? await sessionManager.getSessionInfo(repo, issueNum) : null;
    const workspacePath = providedWorkspacePath || sessionInfo?.snapshotWorkspacePath || config.workspacePath;

    // NOTE: Automatic/keyword-based PR reviews are disabled.
    // Reviews should be triggered only via explicit mention commands: @numrh-saas /review

    // Handle feature implementation request
    if (action === 'opened' && pr.body?.toLowerCase().includes('implement')) {
      console.log(`🚀 Feature implementation requested for PR #${pr.number}`);
      
      const implementationPrompt = await prReviewer.implementFeature(repo, pr.number, workspacePath);
      
      // Use agent to implement
      if (sessionInfo?.sessionId) {
        const responseText = await agentService.spawnAgentAndCollectResponse(
          implementationPrompt as string,
          workspacePath,
          {
            resumeSessionId: sessionInfo.sessionId,
            timeout: 10 * 60 * 1000, // 10 minutes for implementation
          }
        );

        // Post implementation update to PR
        await githubService.postPRComment(
          repo,
          pr.number,
          `🤖 **Implementation Update:**\n\n${responseText.substring(0, 5000)}`
        );
      } else if (issueNum) {
        // Post to associated issue
        await githubService.postComment(
          repo,
          issueNum,
          `🚀 **Feature Implementation Started**\n\nWorking on implementing feature from PR #${pr.number}...`
        );
      }
    }

    // Handle bug fix request
    if (action === 'opened' && pr.body?.toLowerCase().includes('fix bug')) {
      console.log(`🐛 Bug fix requested for PR #${pr.number}`);
      
      const review = await prReviewer.reviewPullRequest(repo, pr.number, workspacePath);
      
      if (review.bugsFound.length > 0) {
        // Auto-fix bugs
        await prReviewer.autoFixBugs(repo, pr.number, workspacePath, review.bugsFound);
        
        await githubService.postPRComment(
          repo,
          pr.number,
          `🔧 **Auto-fixed ${review.bugsFound.length} bugs**\n\nPlease review the changes and commit if acceptable.`
        );
      }
    }
  } catch (err: any) {
    console.error('❌ Error handling PR:', err);
    await githubService.postErrorComment(repo, pr.number, err);
  }
}

/**
 * Handle PR review comments
 */
export async function handlePRReview(repo: string, pr: any, reviewData: any, providedWorkspacePath?: string): Promise<void> {
  console.log(`💬 PR Review comment on PR #${pr.number}`);
  
  try {
    const comment = reviewData.comment || reviewData.review;
    if (!comment) return;
    const workspacePath = providedWorkspacePath || config.workspacePath;

    // Check if review requests changes or implementation
    const body = comment.body?.toLowerCase() || '';
    
    if (body.includes('implement') || body.includes('add feature')) {
      console.log(`🚀 Feature implementation requested via review comment`);
      // Similar to handlePullRequest implementation logic
    }

    if (body.includes('fix') || body.includes('bug')) {
      console.log(`🐛 Bug fix requested via review comment`);
      // Similar to handlePullRequest bug fix logic
    }
  } catch (err: any) {
    console.error('❌ Error handling PR review:', err);
  }
}

// Note: Webhook routes have been moved to src/api/routes/webhook.routes.ts
// The old route handlers below are kept for reference but are no longer used

/**
 * Main webhook handler (DEPRECATED - moved to webhook.routes.ts)
 */
/* DEPRECATED
app.post('/github/event', async (req: Request, res: Response) => {
  try {
    // Verify webhook signature
    const signature = req.headers['x-hub-signature-256'] || req.headers['X-Hub-Signature-256'];
    const rawBody = req.body; // This is a Buffer from express.raw()
    
    const isValid = verifyGitHubWebhook(
      rawBody,
      signature,
      config.githubWebhookSecret
    );

    if (!isValid) {
      console.error('❌ Webhook signature verification failed - rejecting request');
      return res.status(401).json({
        error: 'Invalid webhook signature',
        message: 'Request signature does not match expected signature. Please verify GITHUB_WEBHOOK_SECRET is set correctly.',
      });
    }

    // Parse JSON body after verification
    let body: any;
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch (parseError) {
      console.error('❌ Failed to parse webhook body as JSON:', parseError);
      return res.status(400).json({
        error: 'Invalid JSON payload',
        message: 'Request body is not valid JSON',
      });
    }

    const eventHeader = req.headers['x-github-event'] || req.headers['X-GitHub-Event'];
    const event = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;
    const { action, issue, comment, repository } = body || {};

    console.log(`📥 Received webhook event: ${event || '(none)'}`);
    console.log(`📥 Action: ${action || '(none)'}`);
    console.log(`📥 Repository: ${repository?.full_name || '(none)'}`);
    console.log(`📥 Issue number: ${issue?.number || '(none)'}`);

    // 1. Handle GitHub Ping
    if (event === 'ping' || event?.toLowerCase() === 'ping') {
      const deliveryId = req.headers['x-github-delivery'] || req.headers['X-GitHub-Delivery'];
      const hookId = req.headers['x-github-hook-id'] || req.headers['X-GitHub-Hook-ID'];
      console.log('✅ GitHub connection verified.');
      console.log(`📦 Delivery ID: ${deliveryId || '(none)'}`);
      console.log(`🔗 Hook ID: ${hookId || '(none)'}`);
      res.status(200).send('pong');
      return;
    }

  const repo = repository?.full_name;
  const pullRequest = body?.pull_request;

  // Update req.body for compatibility with existing code
  req.body = body;

  // Handle pull request events
  if (event === 'pull_request') {
    console.log(`📥 Received pull_request event: ${action}`);
    res.status(202).send('Processing PR event...');
    
    if (pullRequest && repo) {
      handlePullRequest(repo, pullRequest, action).catch((err) => {
        console.error('❌ Unhandled error in handlePullRequest:', err);
      });
    }
    return;
  }

  // Handle PR review comments
  if (event === 'pull_request_review_comment' || event === 'pull_request_review') {
    console.log(`📥 Received PR review event: ${action}`);
    res.status(202).send('Processing PR review...');
    
    if (pullRequest && repo) {
      // Also allow explicit mention-commands from review comments (prefer issue_comment for PR conversation)
      const reviewComment = body?.comment || body?.review || body;
      handleMentionCommandFromIssueComment({ repo, issue: { number: pullRequest.number, pull_request: {} }, comment: reviewComment }).catch((err) => {
        console.error('❌ Unhandled error in mention-command handler (PR review event):', err);
      });

      handlePRReview(repo, pullRequest, body).catch((err) => {
        console.error('❌ Unhandled error in handlePRReview:', err);
      });
    }
    return;
  }

  // Defensive check: Ensure we have the minimum required data for issue events
  if (!repository || !issue) {
    console.log(`⚠️ Event ignored: missing repository (${!!repository}) or issue (${!!issue})`);
    return res.status(200).send('Event ignored (missing repository/issue data).');
  }

  const issueNum = issue.number;
  console.log(`✅ Processing event for ${repo}#${issueNum}`);

  // 2. ON NEW ISSUE CREATED
  if (event === 'issues' && action === 'opened') {
    console.log(`ℹ️ Issue opened ${repo}#${issueNum} - waiting for readiness label (ready/agent:ready/ready:agent).`);
    res.status(200).send('Issue opened; waiting for readiness label.');
    return;
  }

  // 2b. ON ISSUE LABELED (trigger agent when specific label applied)
  if (event === 'issues' && action === 'labeled') {
    const labelName = body?.label?.name?.toLowerCase() || '';
    console.log(`🏷️ Issue labeled: ${labelName}`);

    // Define trigger labels
    const triggerLabels = ['ready', 'agent:ready', 'ready:agent'];
    const isTrigger = triggerLabels.some((lbl) => labelName === lbl);

    if (!isTrigger) {
      console.log(`ℹ️ Label ${labelName} is not a trigger label; skipping.`);
      return res.status(200).send('Label not a trigger.');
    }

    res.status(202).send('Starting agent workflow from label...');
    startAgentWorkflowForIssue(repo, issueNum, issue)
      .then(async (workflowId) => {
        try {
          await githubService.postComment(
            repo,
            issueNum,
            `🤖 **Agent Workflow Started**\n\nWorkflow ID: \`${workflowId}\`\nLabel: \`${labelName}\``
          );
        } catch (commentError) {
          console.warn('⚠️ Could not post start comment:', commentError);
        }
      })
      .catch(async (err) => {
        console.error('❌ Unhandled error starting workflow (labeled):', err);
        await githubService.postErrorComment(repo, issueNum, err as Error);
      });
    return;
  }

  // 3. ON NEW COMMENT ADDED
  if (event === 'issue_comment' && action === 'created') {
    console.log(`📨 Received issue_comment event: ${action} for ${repo}#${issueNum}`);
    res.status(202).send('Updating agent...');
    // Process asynchronously
    handleMentionCommandFromIssueComment({ repo, issue, comment }).catch((err) => {
      console.error('❌ Unhandled error in mention-command handler (issue_comment):', err);
    });

    handleIssueComment(repo, issueNum, comment).catch((err) => {
      console.error('❌ Unhandled error in handleIssueComment:', err);
      console.error('Error stack:', err.stack);
    });
    return;
  }

    // Unknown event type
    console.log(`⚠️ Unknown event type: ${event}`);
    res.status(200).send('Event type not handled.');
  } catch (error: any) {
    console.error('❌ Error handling webhook:', error);
    res.status(500).json({ error: 'Internal server error', message: error.message });
  }
});

// Alias route for /event/github (handles path rewriting by proxies/Cloudflare)
// This supports cases where the path gets reversed by reverse proxies
app.post('/event/github', async (req: Request, res: Response) => {
  console.log('📥 Received webhook on /event/github (alias for /github/event)');
    // Forward to main handler by creating a new request-like object
    const originalPath = req.path;
    const originalUrl = req.url;
    
    try {
      // Create modified request for webhook handler
      const modifiedReq = Object.create(req);
      Object.defineProperty(modifiedReq, 'path', { value: '/github/event', writable: false });
      Object.defineProperty(modifiedReq, 'url', { value: '/github/event', writable: false });
    
    // Verify webhook signature
    const signature = req.headers['x-hub-signature-256'] || req.headers['X-Hub-Signature-256'];
    const rawBody = req.body; // This is a Buffer from express.raw()
    
    const isValid = verifyGitHubWebhook(
      rawBody,
      signature,
      config.githubWebhookSecret
    );

    if (!isValid) {
      console.error('❌ Webhook signature verification failed - rejecting request');
      return res.status(401).json({
        error: 'Invalid webhook signature',
        message: 'Request signature does not match expected signature. Please verify GITHUB_WEBHOOK_SECRET is set correctly.',
      });
    }

    // Parse JSON body after verification
    let body: any;
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch (parseError) {
      console.error('❌ Failed to parse webhook body as JSON:', parseError);
      return res.status(400).json({
        error: 'Invalid JSON payload',
        message: 'Request body is not valid JSON',
      });
    }

    const eventHeader = req.headers['x-github-event'] || req.headers['X-GitHub-Event'];
    const event = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;
    const { action, issue, comment, repository } = body || {};

    console.log(`📥 Received webhook event: ${event || '(none)'}`);
    console.log(`📥 Action: ${action || '(none)'}`);
    console.log(`📥 Repository: ${repository?.full_name || '(none)'}`);
    console.log(`📥 Issue number: ${issue?.number || '(none)'}`);

    // 1. Handle GitHub Ping
    if (event === 'ping' || event?.toLowerCase() === 'ping') {
      const deliveryId = req.headers['x-github-delivery'] || req.headers['X-GitHub-Delivery'];
      const hookId = req.headers['x-github-hook-id'] || req.headers['X-GitHub-Hook-ID'];
      console.log('✅ GitHub connection verified.');
      console.log(`📦 Delivery ID: ${deliveryId || '(none)'}`);
      console.log(`🔗 Hook ID: ${hookId || '(none)'}`);
      res.status(200).send('pong');
      return;
    }

    const repo = repository?.full_name;
    const pullRequest = body?.pull_request;

    // Update req.body for compatibility with existing code
    req.body = body;

    // Handle pull request events
    if (event === 'pull_request') {
      console.log(`📥 Received pull_request event: ${action}`);
      res.status(202).send('Processing PR event...');
      
      if (pullRequest && repo) {
        handlePullRequest(repo, pullRequest, action).catch((err) => {
          console.error('❌ Unhandled error in handlePullRequest:', err);
        });
      }
      return;
    }

    // Handle PR review comments
    if (event === 'pull_request_review_comment' || event === 'pull_request_review') {
      console.log(`📥 Received PR review event: ${action}`);
      res.status(202).send('Processing PR review...');
      
      if (pullRequest && repo) {
        // Also allow explicit mention-commands from review comments (prefer issue_comment for PR conversation)
        const reviewComment = body?.comment || body?.review || body;
        handleMentionCommandFromIssueComment({ repo, issue: { number: pullRequest.number, pull_request: {} }, comment: reviewComment }).catch((err) => {
          console.error('❌ Unhandled error in mention-command handler (PR review event):', err);
        });

        handlePRReview(repo, pullRequest, body).catch((err) => {
          console.error('❌ Unhandled error in handlePRReview:', err);
        });
      }
      return;
    }

    // Defensive check: Ensure we have the minimum required data for issue events
    if (!repository || !issue) {
      console.log(`⚠️ Event ignored: missing repository (${!!repository}) or issue (${!!issue})`);
      return res.status(200).send('Event ignored (missing repository/issue data).');
    }

    const issueNum = issue.number;
    console.log(`✅ Processing event for ${repo}#${issueNum}`);

    // 2. ON NEW ISSUE CREATED
    if (event === 'issues' && action === 'opened') {
      console.log(`ℹ️ Issue opened ${repo}#${issueNum} - waiting for readiness label (ready/agent:ready/ready:agent).`);
      res.status(200).send('Issue opened; waiting for readiness label.');
      return;
    }

    // 2b. ON ISSUE LABELED (trigger agent when specific label applied)
    if (event === 'issues' && action === 'labeled') {
      const labelName = body?.label?.name?.toLowerCase() || '';
      console.log(`🏷️ Issue labeled: ${labelName}`);

      // Define trigger labels
      const triggerLabels = ['ready', 'agent:ready', 'ready:agent'];
      const isTrigger = triggerLabels.some((lbl) => labelName === lbl);

      if (!isTrigger) {
        console.log(`ℹ️ Label ${labelName} is not a trigger label; skipping.`);
        return res.status(200).send('Label not a trigger.');
      }

      res.status(202).send('Starting agent workflow from label...');
      startAgentWorkflowForIssue(repo, issueNum, issue)
        .then(async (workflowId) => {
          try {
            await githubService.postComment(
              repo,
              issueNum,
              `🤖 **Agent Workflow Started**\n\nWorkflow ID: \`${workflowId}\`\nLabel: \`${labelName}\``
            );
          } catch (commentError) {
            console.warn('⚠️ Could not post start comment:', commentError);
          }
        })
        .catch(async (err) => {
          console.error('❌ Unhandled error starting workflow (labeled):', err);
          await githubService.postErrorComment(repo, issueNum, err as Error);
        });
      return;
    }

    // 3. ON NEW COMMENT ADDED
    if (event === 'issue_comment' && action === 'created') {
      console.log(`📨 Received issue_comment event: ${action} for ${repo}#${issueNum}`);
      res.status(202).send('Updating agent...');
      // Process asynchronously
      handleMentionCommandFromIssueComment({ repo, issue, comment }).catch((err) => {
        console.error('❌ Unhandled error in mention-command handler (issue_comment):', err);
      });

      handleIssueComment(repo, issueNum, comment).catch((err) => {
        console.error('❌ Unhandled error in handleIssueComment:', err);
        console.error('Error stack:', err.stack);
      });
      return;
    }

    // Unknown event type
    console.log(`⚠️ Unknown event type: ${event}`);
    res.status(200).send('Event type not handled.');
  } catch (error: any) {
    console.error('❌ Error handling webhook:', error);
    res.status(500).json({ error: 'Internal server error', message: error.message });
    } finally {
      // Path restoration not needed since we used a modified object
    }
});
DEPRECATED */

// Note: Server setup has been moved to src/server.ts
// This file now only contains webhook handler functions that are exported
// and used by src/api/routes/webhook.routes.ts

// Note: This file is meant to be imported, not run directly
// Use src/webhook.ts as the entry point instead
