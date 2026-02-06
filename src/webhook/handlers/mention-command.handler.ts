/**
 * Mention Command Handler
 * Handles bot mention commands (e.g., @numrh-saas /review, /plan, /fix, etc.).
 * This is the largest handler — orchestrates commands that trigger Temporal workflows.
 */

import { config } from '../../config/index.js';
import { sessionManager } from '../../services/session-manager.js';
import { workspaceSnapshot } from '../../services/workspace-snapshot.js';
import { githubService, buildGitRemoteUrl } from '../../services/github.js';
import { agentService } from '../../services/agent.js';
import { prReviewer } from '../../services/pr-reviewer.js';
import { taskService } from '../../services/task.service.js';
import { projectService } from '../../services/project.service.js';
import { commandRunService, buildCommandKey } from '../../services/command-run.service.js';
import { execCommand, escapeShell } from '../../utils/shell.js';
import { logger } from '../../utils/logger.js';
import type { MentionCommandPayload } from '../webhook.types.js';
import {
  parseMentionCommand,
  stripMentionAndCommand,
  truncateForGitHub,
  isBotUser,
  formatAlreadyProcessed,
  formatProcessing,
  formatStatus,
} from '../utils/webhook.helpers.js';
import {
  resolveSnapshotWorkspaceForIssue,
  runAllowlistedChecks,
  createPRCheckoutSnapshot,
  getPRFilesSummary,
  getIssueDetailsForPrompt,
  getPRDetailsForPrompt,
} from '../utils/activity-wrappers.js';
import { startAgentWorkflowForIssue } from './workflow.handler.js';

/**
 * Handle mention commands from issue comments.
 */
export async function handleMentionCommandFromIssueComment(payload: MentionCommandPayload): Promise<void> {
  const { repo, issue, comment, workspacePath: providedWorkspacePath } = payload;
  const issueNum = issue.number;

  logger.info('handleMentionCommandFromIssueComment called', {
    repo, issueNum, providedWorkspacePath,
    configWorkspacePath: config.workspacePath,
  });

  if (!comment || isBotUser(comment)) return;
  const parsed = parseMentionCommand(comment.body);
  if (!parsed) return;
  if ((comment.body || '').includes('<!-- numrh-saas:command-run -->')) return;

  const workspacePath = providedWorkspacePath || config.workspacePath;

  logger.info('Workspace path resolved', {
    providedWorkspacePath, finalWorkspacePath: workspacePath,
    usingProvided: !!providedWorkspacePath,
  });

  const isPR = !!issue.pull_request;
  const targetType = isPR ? 'pr' : 'issue';
  const targetNumber = issueNum;

  // /status — report only
  if (parsed.command === '/status') {
    const recent = await commandRunService.getRecentByTarget(workspacePath, { repo, targetType, targetNumber, limit: 5 });
    await githubService.postComment(repo, issueNum,
      formatStatus(recent.map((r) => ({
        command: r.command, status: r.status, resultUrl: r.resultUrl,
        createdAt: r.createdAt?.toISOString?.() || undefined,
      })))
    );
    return;
  }

  // /rerun — re-run the most recent command
  if (parsed.command === '/rerun') {
    const recent = await commandRunService.getRecentByTarget(workspacePath, { repo, targetType, targetNumber, limit: 5 });
    const last = recent.find((r) => r.command !== '/status' && r.command !== '/rerun');
    if (!last) {
      await githubService.postComment(repo, issueNum, `⚠️ **Nothing to rerun**\n\nNo previous command found.\n\n<!-- numrh-saas:command-run -->`);
      return;
    }
    const rerunKey = `${buildCommandKey(repo, targetType, targetNumber, last.command)}:rerun:${Date.now()}`;
    const run = await commandRunService.start(workspacePath, {
      repo, targetType, targetNumber, command: last.command,
      sourceCommentId: comment.id ? String(comment.id) : null,
      sourceCommentUrl: comment.html_url || null,
      commandKeyOverride: rerunKey, forceNew: true,
    });
    await githubService.postComment(repo, issueNum, `🔁 **Rerun started**\n\nCommand: \`${run.command}\`\n\n<!-- numrh-saas:command-run -->`);
    (parsed as any).command = last.command;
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
    repo, targetType, targetNumber, command: parsed.command,
    sourceCommentId: comment.id ? String(comment.id) : null,
    sourceCommentUrl: comment.html_url || null,
    commandKeyOverride: commandKey,
    forceNew: !!(parsed.force || commandKeyOverride),
  });

  await githubService.postComment(repo, issueNum, formatProcessing({ command: run.command }));

  try {
    switch (parsed.command) {
      case '/plan':
        await handlePlanCommand({ repo, issueNum, workspacePath, isPR, comment, commandKey, issue });
        return;
      case '/continue':
        await handleContinueCommand({ repo, issueNum, workspacePath, isPR, comment, commandKey, issue, providedWorkspacePath });
        return;
      case '/implement':
        await handleImplementCommand({ repo, issueNum, workspacePath, isPR, comment, commandKey, issue, providedWorkspacePath });
        return;
      case '/review':
        await handleReviewCommand({ repo, issueNum, workspacePath, isPR, commandKey });
        return;
      case '/diff-summary':
        await handleDiffSummaryCommand({ repo, issueNum, workspacePath, isPR, commandKey });
        return;
      case '/check':
      case '/tests':
        await handleCheckTestsCommand({ repo, issueNum, workspacePath, isPR, commandKey, comment, command: parsed.command });
        return;
      case '/refactor':
        await handleRefactorCommand({ repo, issueNum, workspacePath, isPR, comment, commandKey, issue, providedWorkspacePath });
        return;
      case '/lint':
        await handleLintCommand({ repo, issueNum, workspacePath, isPR, commandKey });
        return;
      case '/build-and-fix':
        await handleBuildAndFixCommand({ repo, issueNum, workspacePath, isPR, commandKey });
        return;
      case '/security':
        await handleSecurityCommand({ repo, issueNum, workspacePath, isPR, commandKey });
        return;
      case '/scope':
      case '/explain':
      case '/summarize':
      case '/closeout':
        await handleAgentNLCommand({ repo, issueNum, workspacePath, isPR, commandKey, command: parsed.command });
        return;
      case '/fix':
        await handleFixCommand({ repo, issueNum, workspacePath, isPR, commandKey, issue });
        return;
      case '/commit-push':
        await handleCommitPushCommand({ repo, issueNum, workspacePath, isPR, comment, commandKey });
        return;
      default:
        logger.warn(`Unknown command: ${parsed.command}`);
    }
  } catch (err: any) {
    const message = err instanceof Error ? err.message : String(err);
    await commandRunService.markFailed(workspacePath, commandKey, { message });
    await githubService.postComment(repo, issueNum,
      `❌ **Command failed**\n\nCommand: \`${parsed.command}\`\nError: ${message}\n\n<!-- numrh-saas:command-run -->`
    );
  }
}

// ---------- Individual command handlers ----------

interface CmdContext {
  repo: string;
  issueNum: number;
  workspacePath: string;
  isPR: boolean;
  commandKey: string;
  comment?: any;
  issue?: any;
  providedWorkspacePath?: string;
  command?: string;
}

async function handlePlanCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey } = ctx;
  const extra = stripMentionAndCommand(comment.body || '');
  const details = isPR
    ? await getPRDetailsForPrompt(repo, issueNum)
    : await getIssueDetailsForPrompt(repo, issueNum);
  const filesSummary = isPR ? await getPRFilesSummary(repo, issueNum) : null;
  const topFiles = filesSummary?.files?.slice(0, 15).map((f) => `- ${f.filename} (+${f.additions} -${f.deletions})`).join('\n') || '';

  const prompt = [
    `Create a practical execution plan for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}.`,
    '', 'Context:', `Title: ${details.title}`,
    details.url ? `URL: ${details.url}` : '',
    details.body ? `Description:\n${details.body}` : 'Description: (empty)',
    extra ? `Extra instructions from user comment:\n${extra}` : '',
    filesSummary ? `Changed files (top):\n${topFiles || '(none)'}` : '',
  ].filter(Boolean).join('\n');

  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    await githubService.postComment(repo, issueNum, `⚠️ **Project not found**\n\nCould not find project for workspace.\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'plan', skipped: true, reason: 'project_not_found' } });
    return;
  }

  const tasks = await taskService.getTasksByProject(workspacePath);
  let task = tasks.find((t) => t.githubIssueNumber === issueNum);
  if (!task) {
    task = await taskService.createTask(workspacePath, {
      projectId: project.project.id, githubIssueNumber: issueNum,
      title: details.title || `${isPR ? 'PR' : 'Issue'} #${issueNum}`,
      description: details.body || '', state: 'BACKLOG', priority: 'MEDIUM',
      filesToModify: [], filesToRead: [], filesToIgnore: [], dependencies: [], blockers: [],
    }, {
      workflowName: 'handleMentionCommandFromIssueComment', activityName: 'direct-call',
      source: 'webhook-server', workspaceSource: 'config.workspacePath',
      additionalInfo: { issueNumber: issueNum, repo, command: '/plan', isPR },
    });
  }

  const { createTemporalClient } = await import('../../temporal/client.js');
  const { planningWorkflow } = await import('../../temporal/workflows/planning.workflow.js');
  const { getTemporalConfig } = await import('../../config/temporal.config.js');
  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const workflowId = `plan-${issueNum}-${Date.now()}`;

  const workflowInput = {
    workspacePath, taskId: task.id, githubIssueNumber: issueNum, prompt,
    title: details.title, description: details.body, projectId: project.project.id,
    issueDetails: { title: details.title, body: details.body || '', url: details.url, number: issueNum },
    prDetails: isPR && filesSummary ? {
      files: filesSummary.files?.slice(0, 15).map((f) => ({ filename: f.filename, additions: f.additions, deletions: f.deletions })) || [],
    } : undefined,
  };

  logger.info('Starting planning workflow', { workflowId, workspacePath, taskId: task.id, issueNum });

  await temporalClient.workflow.start(planningWorkflow, { taskQueue: temporalCfg.taskQueue, workflowId, args: [workflowInput] });
  await githubService.postComment(repo, issueNum,
    `🧭 **Planning started**\n\nWorkflow ID: \`${workflowId}\`\nTask ID: \`${task.id}\`\n\nPlanning workflow is running. The plan and todos will be posted when complete.\n\n<!-- numrh-saas:command-run -->`
  );
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'plan', workflowId, taskId: task.id } });
}

async function handleContinueCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey, issue, providedWorkspacePath: _providedWorkspacePath1 } = ctx;
  const extra = stripMentionAndCommand(comment.body || '');

  if (isPR) {
    const prNumber = issueNum;
    const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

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
    if (runPath === workspacePath) {
      runPath = await createPRCheckoutSnapshot(repo, prNumber, workspacePath);
      cleanup = true;
    }
    try {
      const prompt = ['Continue the previous work.', extra ? `Extra instructions from user comment:\n${extra}` : ''].filter(Boolean).join('\n');
      const responseText = await agentService.spawnAgentAndCollectResponse(prompt, runPath, { resumeSessionId, timeout: 10 * 60 * 1000 });
      const prUpdate = await githubService.updatePullRequestFromWorkspace(repo, prNumber, runPath,
        linkedIssue ? `Continue work (PR #${prNumber}, issue #${linkedIssue})` : `Continue work (PR #${prNumber})`
      );
      const prLine = prUpdate?.url ? `\n\nPR updated: ${prUpdate.url}` : '';
      await githubService.postComment(repo, issueNum, `▶️ **Continue**\n\n${truncateForGitHub(responseText)}${prLine}\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: prUpdate?.url || null, json: { kind: 'continue', prNumber, linkedIssue: linkedIssue || null, updatedPR: !!prUpdate } });
      return;
    } finally {
      if (cleanup && runPath && runPath !== workspacePath) {
        await workspaceSnapshot.cleanup(runPath, workspacePath);
      }
    }
  }

  // Issue: resume if session exists
  const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
  if (sessionInfo?.snapshotWorkspacePath) {
    const prompt = ['Continue the previous work.', extra ? `Extra instructions from user comment:\n${extra}` : ''].filter(Boolean).join('\n');
    const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
      resumeSessionId: sessionInfo.sessionId, timeout: 10 * 60 * 1000,
    });
    const prInfo = await githubService.createDraftPullRequest(repo, issueNum, sessionInfo.snapshotWorkspacePath, {
      title: `[Draft] Continue - Issue #${issueNum}`, commitMessage: `Continue work for issue #${issueNum}`,
    });
    const prLine = prInfo?.url ? `\n\nPR: ${prInfo.url}` : '';
    await githubService.postComment(repo, issueNum, `▶️ **Continue**\n\n${truncateForGitHub(responseText)}${prLine}\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: prInfo?.url || null, json: { kind: 'continue', resumed: true, issueNumber: issueNum, prCreatedOrUpdated: !!prInfo } });
    return;
  }

  const details = await getIssueDetailsForPrompt(repo, issueNum);
  const prompt = [
    `Continue work for Issue #${issueNum}.`, '', `Title: ${details.title}`,
    details.url ? `URL: ${details.url}` : '', details.body ? `Description:\n${details.body}` : 'Description: (empty)',
    extra ? `Extra instructions from user comment:\n${extra}` : '',
  ].filter(Boolean).join('\n');
  const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, prompt, '/continue', workspacePath);
  await githubService.postComment(repo, issueNum, `🤖 **Continue started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'continue', workflowId, issueNumber: issueNum } });
}

async function handleImplementCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey, issue, providedWorkspacePath: _providedWorkspacePath2 } = ctx;
  const extra = stripMentionAndCommand(comment.body || '');

  if (isPR) {
    const prNumber = issueNum;
    const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const prTitle = String(prInfo.title || `PR #${prNumber}`);
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

    if (!linkedIssue) {
      await githubService.postComment(repo, issueNum,
        `⚠️ **/implement needs a linked issue**\n\nI couldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`@numrh-saas /implement\` on the issue.\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', skipped: true, reason: 'no_linked_issue', prNumber } });
      return;
    }

    const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
    const issueInfo = JSON.parse(issueView.stdout || '{}');
    const prompt = [
      `Implement the requested work for Issue #${linkedIssue} (triggered from PR #${prNumber}).`, '',
      `PR Title: ${prTitle}`, prInfo.url ? `PR URL: ${String(prInfo.url)}` : '',
      extra ? `Extra instructions from user comment:\n${extra}` : '', '',
      `Issue Title: ${String(issueInfo.title || `Issue #${linkedIssue}`)}`,
      issueInfo.url ? `Issue URL: ${String(issueInfo.url)}` : '',
      issueInfo.body ? `Issue Description:\n${String(issueInfo.body)}` : 'Issue Description: (empty)',
    ].filter(Boolean).join('\n');

    const workflowId = await startAgentWorkflowForIssue(repo, linkedIssue, issueInfo, prompt, '/implement', workspacePath);
    await githubService.postComment(repo, issueNum,
      `🤖 **Implementation started**\n\nLinked Issue: #${linkedIssue}\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', workflowId, linkedIssue, prNumber } });
    return;
  }

  const issueDetails = await getIssueDetailsForPrompt(repo, issueNum);
  const issuePrompt = [
    `Implement the requested work for Issue #${issueNum}.`, '', `Title: ${issueDetails.title}`,
    issueDetails.url ? `URL: ${issueDetails.url}` : '',
    issueDetails.body ? `Description:\n${issueDetails.body}` : 'Description: (empty)',
    extra ? `Extra instructions from user comment:\n${extra}` : '',
  ].filter(Boolean).join('\n');
  const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, issuePrompt, '/implement', workspacePath);
  await githubService.postComment(repo, issueNum, `🤖 **Implementation started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'implement', workflowId, issueNumber: issueNum } });
}

async function handleReviewCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  if (!isPR) {
    await githubService.postComment(repo, issueNum, `⚠️ **/review is for Pull Requests only**\n\nPlease run this command on a PR comment thread.\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'review', skipped: true, reason: 'not_a_pr' } });
    return;
  }
  const prNumber = issueNum;
  const { prReviewWorkflow } = await import('../../temporal/workflows/pr-review.workflow.js');
  const { createTemporalClient } = await import('../../temporal/client.js');
  const { getTemporalConfig } = await import('../../config/temporal.config.js');
  const temporalCfg = getTemporalConfig();
  const workflowId = `pr-review-${repo.replace(/\//g, '-')}-${prNumber}-${Date.now()}`;
  const temporalClient = await createTemporalClient();
  await temporalClient.workflow.start(prReviewWorkflow, { taskQueue: temporalCfg.taskQueue, workflowId, args: [{ repo, prNumber, workspacePath, commandKey }] });
  await githubService.postComment(repo, issueNum,
    `🔍 **PR review workflow started**\n\nReview will run in the background. You will get a comment when the review is complete (with inline comments and REQUEST_CHANGES/APPROVE).\n\n<!-- numrh-saas:command-run -->`
  );
}

async function handleDiffSummaryCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  if (!isPR) {
    await githubService.postComment(repo, issueNum, `⚠️ **/diff-summary is for PRs only**\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'diff-summary', skipped: true } });
    return;
  }
  const summary = await getPRFilesSummary(repo, issueNum);
  const top = summary.files.slice(0, 25).map((f) => `- \`${f.filename}\` (${f.status}) +${f.additions} -${f.deletions}`).join('\n');
  const body = `## Diff summary\n\n- Files: **${summary.totalFiles}**\n- Additions: **${summary.totalAdditions}**\n- Deletions: **${summary.totalDeletions}**\n\n### Files (top)\n${top || '- (none)'}\n\n<!-- numrh-saas:command-run -->`;
  await githubService.postComment(repo, issueNum, body);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'diff-summary', totals: summary } });
}

async function handleCheckTestsCommand(ctx: CmdContext & { command: string }): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey, comment, command } = ctx;
  const extra = stripMentionAndCommand(comment?.body || '');
  const wantsFull = /\bfull\b/i.test(extra);
  const mode = command === '/check' ? 'check' : wantsFull ? ('tests-full' as const) : ('tests-default' as const);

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
    const result = await runAllowlistedChecks({ cwd: runPath, mode, timeoutMs: 10 * 60 * 1000 });
    const durationMs = Date.now() - startedAt;

    const lines = [
      result.ok ? '✅ **Checks passed**' : '❌ **Checks failed**', '',
      `Command: \`${command}\`${command === '/tests' ? (wantsFull ? ' (full)' : ' (default)') : ''}`,
      `Workspace: \`${runPath.split('/').pop() || runPath}\``,
      `Duration: ${Math.round(durationMs / 1000)}s`, '', '### Output (truncated)',
      ...result.steps.flatMap((s) => [`#### ${s.ok ? '✅' : '❌'} ${s.label}`, '```', truncateForGitHub([s.stdout, s.stderr].filter(Boolean).join('\n\n'), 12000), '```']),
      '', '<!-- numrh-saas:command-run -->',
    ];

    await githubService.postComment(repo, issueNum, truncateForGitHub(lines.join('\n')));
    if (result.ok) {
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: command.slice(1), ok: true, mode, durationMs } });
    } else {
      await commandRunService.markFailed(workspacePath, commandKey, { message: `${command} failed`, details: { mode, durationMs } });
    }
  } finally {
    if (cleanup && runPath && runPath !== workspacePath) {
      await workspaceSnapshot.cleanup(runPath, workspacePath);
    }
  }
}

async function handleRefactorCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey, issue, providedWorkspacePath: _providedWorkspacePath3 } = ctx;
  const extra = stripMentionAndCommand(comment.body || '');

  if (isPR) {
    const prNumber = issueNum;
    const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json body,title,number,url`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

    if (!linkedIssue) {
      await githubService.postComment(repo, issueNum,
        `⚠️ **/refactor needs a linked issue**\n\nI couldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`@numrh-saas /refactor\` on the issue.\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', skipped: true, reason: 'no_linked_issue', prNumber } });
      return;
    }

    const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
    if (sessionInfo?.snapshotWorkspacePath) {
      const prompt = ['Refactor the code to improve quality and maintainability.', 'Do not change behavior unless necessary.',
        extra ? `Extra instructions from user comment:\n${extra}` : ''].filter(Boolean).join('\n');
      const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
        resumeSessionId: sessionInfo.sessionId, timeout: 10 * 60 * 1000,
      });
      const check = await runAllowlistedChecks({ cwd: sessionInfo.snapshotWorkspacePath, mode: 'check', timeoutMs: 10 * 60 * 1000 });
      const body = ['🧹 **Refactor**', '', truncateForGitHub(responseText, 20000), '',
        check.ok ? '✅ **Post-refactor check passed (`yarn build`)**' : '❌ **Post-refactor check failed (`yarn build`)**', '',
        '```', truncateForGitHub(check.steps.map((s) => `[${s.ok ? 'OK' : 'FAIL'}] ${s.label}\n${[s.stdout, s.stderr].filter(Boolean).join('\n\n')}`).join('\n\n'), 12000), '```', '', '<!-- numrh-saas:command-run -->',
      ].join('\n');
      await githubService.postComment(repo, issueNum, truncateForGitHub(body));
      if (check.ok) {
        await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', ok: true, linkedIssue, prNumber } });
      } else {
        await commandRunService.markFailed(workspacePath, commandKey, { message: '/refactor check failed', details: { linkedIssue, prNumber } });
      }
      return;
    }

    const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
    const issueInfo = JSON.parse(issueView.stdout || '{}');
    const prompt = [
      `Refactor and improve code quality for Issue #${linkedIssue} (triggered from PR #${prNumber}).`, '',
      `Issue Title: ${String(issueInfo.title || `Issue #${linkedIssue}`)}`,
      issueInfo.url ? `Issue URL: ${String(issueInfo.url)}` : '',
      issueInfo.body ? `Issue Description:\n${String(issueInfo.body)}` : 'Issue Description: (empty)',
      extra ? `Extra instructions from user comment:\n${extra}` : '', '', 'After making changes, run `yarn build`.',
    ].filter(Boolean).join('\n');
    const workflowId = await startAgentWorkflowForIssue(repo, linkedIssue, issueInfo, prompt, '/refactor', workspacePath);
    await githubService.postComment(repo, issueNum, `🤖 **Refactor started**\n\nLinked Issue: #${linkedIssue}\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', workflowId, linkedIssue, prNumber } });
    return;
  }

  // Issue path
  const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
  if (sessionInfo?.snapshotWorkspacePath) {
    const prompt = ['Refactor the code to improve quality and maintainability.', 'Do not change behavior unless necessary.',
      extra ? `Extra instructions from user comment:\n${extra}` : ''].filter(Boolean).join('\n');
    const responseText = await agentService.spawnAgentAndCollectResponse(prompt, sessionInfo.snapshotWorkspacePath, {
      resumeSessionId: sessionInfo.sessionId, timeout: 10 * 60 * 1000,
    });
    const check = await runAllowlistedChecks({ cwd: sessionInfo.snapshotWorkspacePath, mode: 'check', timeoutMs: 10 * 60 * 1000 });
    const body = ['🧹 **Refactor**', '', truncateForGitHub(responseText, 20000), '',
      check.ok ? '✅ **Post-refactor check passed (`yarn build`)**' : '❌ **Post-refactor check failed (`yarn build`)**', '',
      '```', truncateForGitHub(check.steps.map((s) => `[${s.ok ? 'OK' : 'FAIL'}] ${s.label}\n${[s.stdout, s.stderr].filter(Boolean).join('\n\n')}`).join('\n\n'), 12000), '```', '', '<!-- numrh-saas:command-run -->',
    ].join('\n');
    await githubService.postComment(repo, issueNum, truncateForGitHub(body));
    if (check.ok) {
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', ok: true } });
    } else {
      await commandRunService.markFailed(workspacePath, commandKey, { message: '/refactor check failed' });
    }
    return;
  }

  const details = await getIssueDetailsForPrompt(repo, issueNum);
  const prompt = [
    `Refactor and improve code quality for Issue #${issueNum}.`, '', `Title: ${details.title}`,
    details.url ? `URL: ${details.url}` : '', details.body ? `Description:\n${details.body}` : 'Description: (empty)',
    extra ? `Extra instructions from user comment:\n${extra}` : '', '', 'After making changes, run `yarn build`.',
  ].filter(Boolean).join('\n');
  const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, prompt, '/refactor', workspacePath);
  await githubService.postComment(repo, issueNum, `🤖 **Refactor started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'refactor', workflowId, issueNumber: issueNum } });
}

async function handleLintCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const { createTemporalClient } = await import('../../temporal/client.js');
  const { getTemporalConfig } = await import('../../config/temporal.config.js');
  const { lintWorkflow } = await import('../../temporal/workflows/lint.workflow.js');
  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const workflowId = `lint-${repo.replace('/', '_')}-${issueNum}-${Date.now()}`;
  await temporalClient.workflow.start(lintWorkflow, { taskQueue: temporalCfg.taskQueue, workflowId, args: [{ repo, issueNum, workspacePath, isPR }] });
  await githubService.postComment(repo, issueNum, `🔍 **Lint started**\n\nWorkflow ID: \`${workflowId}\`\n\nResults will be posted when the run finishes.\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'lint', workflowId } });
}

async function handleBuildAndFixCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  let project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) project = await projectService.getProjectByGithubRepo(repo);
  if (!project) {
    await githubService.postComment(repo, issueNum,
      `⚠️ **Build-and-fix failed**\n\nProject not found for workspace or repo \`${repo}\`.\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'build-and-fix', error: 'project_not_found' } });
    return;
  }
  const { createTemporalClient } = await import('../../temporal/client.js');
  const { getTemporalConfig } = await import('../../config/temporal.config.js');
  const { buildAndFixWorkflow } = await import('../../temporal/workflows/build-and-fix.workflow.js');
  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const workflowId = `build-and-fix-${repo.replace(/\//g, '-')}-${issueNum}-${Date.now()}`;
  await temporalClient.workflow.start(buildAndFixWorkflow, { taskQueue: temporalCfg.taskQueue, workflowId, args: [{ repo, issueNum, workspacePath, isPR }] });
  await githubService.postComment(repo, issueNum,
    `🔨 **Build-and-fix started**\n\nWorkflow ID: \`${workflowId}\`\n\nRuns \`yarn build\`; if it fails, the agent will fix the code and may open a PR.\n\n<!-- numrh-saas:command-run -->`
  );
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'build-and-fix', workflowId } });
}

async function handleSecurityCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  if (!isPR) {
    await githubService.postComment(repo, issueNum, `⚠️ **/security is for PRs only**\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'security', skipped: true } });
    return;
  }
  const snapshotPath = await createPRCheckoutSnapshot(repo, issueNum, workspacePath);
  const review = await prReviewer.reviewPullRequest(repo, issueNum, snapshotPath);
  await workspaceSnapshot.cleanup(snapshotPath, workspacePath);
  const body = `## Security review (REQUEST_CHANGES)\n\n${review.summary || '(no summary)'}\n\n<!-- numrh-saas:command-run -->`;
  const submitted = await githubService.submitRequestChangesReview(repo, issueNum, body, []);
  await commandRunService.markDone(workspacePath, commandKey, { url: submitted.url, json: { kind: 'security_review', prNumber: issueNum } });
  await githubService.postComment(repo, issueNum, `✅ **Security review submitted**\n\n${submitted.url || '(URL unavailable)'}\n\n<!-- numrh-saas:command-run -->`);
}

async function handleAgentNLCommand(ctx: CmdContext & { command: string }): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey, command } = ctx;
  const prompt = (() => {
    if (command === '/scope') return `Provide the minimal change scope for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}. List impacted files/areas and a rollback strategy.`;
    if (command === '/explain') return `Explain how the current implementation works for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}. Reference key modules and flows briefly.`;
    if (command === '/summarize') return `Summarize the thread for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`} into requirements, acceptance criteria, and open questions.`;
    return `Write closeout notes for ${isPR ? `PR #${issueNum}` : `Issue #${issueNum}`}: summary, risk, and verification checklist.`;
  })();

  let runPath = workspacePath;
  let cleanup = false;
  let resumeSessionId: string | undefined;

  if (isPR) {
    const prView = await execCommand(`gh pr view ${issueNum} --repo ${repo} --json body,title,number,url`);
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
      runPath = await createPRCheckoutSnapshot(repo, issueNum, workspacePath);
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
    const responseText = await agentService.spawnAgentAndCollectResponse(prompt, runPath, { timeout: 10 * 60 * 1000, resumeSessionId });
    await githubService.postComment(repo, issueNum, `${responseText.substring(0, 50000)}\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: command.slice(1) } });
  } finally {
    if (cleanup && runPath && runPath !== workspacePath) {
      await workspaceSnapshot.cleanup(runPath, workspacePath);
    }
  }
}

async function handleFixCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey, issue } = ctx;
  if (isPR) {
    const prView = await execCommand(`gh pr view ${issueNum} --repo ${repo} --json body,title,number,url`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;

    if (linkedIssue) {
      const issueView = await execCommand(`gh issue view ${linkedIssue} --repo ${repo} --json title,body,number,url`);
      const issueInfo = JSON.parse(issueView.stdout || '{}');
      const workflowId = await startAgentWorkflowForIssue(repo, linkedIssue, issueInfo, undefined, '/fix', workspacePath);
      await githubService.postComment(repo, issueNum, `🤖 **Fix started**\n\nLinked Issue: #${linkedIssue}\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', workflowId, linkedIssue } });
      return;
    }
    await githubService.postComment(repo, issueNum,
      `⚠️ **Fix requested**\n\nI couldn't find a linked issue in the PR body (e.g., "Fixes #123"). Please add one, or run \`@numrh-saas /fix\` on the issue.\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', skipped: true, reason: 'no_linked_issue' } });
    return;
  }
  const workflowId = await startAgentWorkflowForIssue(repo, issueNum, issue, undefined, '/fix', workspacePath);
  await githubService.postComment(repo, issueNum, `🤖 **Fix started**\n\nWorkflow ID: \`${workflowId}\`\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix', workflowId } });
}

async function handleCommitPushCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, comment, commandKey } = ctx;
  const commitMessage = stripMentionAndCommand(comment.body || '').trim();

  if (!commitMessage) {
    await githubService.postComment(repo, issueNum,
      `⚠️ **Commit message required**\n\nPlease provide a commit message after the command:\n\`@numrh-saas /commit-push Your commit message here\`\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_commit_message' } });
    return;
  }

  let runPath = workspacePath;
  let cleanup = false;

  if (isPR) {
    const prView = await execCommand(`gh pr view ${issueNum} --repo ${repo} --json body,title,number,url,headRefName`);
    const prInfo = JSON.parse(prView.stdout || '{}');
    const prBody = String(prInfo.body || '');
    const issueMatch = prBody.match(/(?:fixes|closes|resolves|issue)\s*#(\d+)/i);
    const linkedIssue = issueMatch ? parseInt(issueMatch[1], 10) : null;
    if (linkedIssue) {
      const sessionInfo = await sessionManager.getSessionInfo(repo, linkedIssue);
      if (sessionInfo?.snapshotWorkspacePath) runPath = sessionInfo.snapshotWorkspacePath;
    }
    if (runPath === workspacePath) {
      runPath = await createPRCheckoutSnapshot(repo, issueNum, workspacePath);
      cleanup = true;
    }
  } else {
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);
    if (sessionInfo?.snapshotWorkspacePath) {
      runPath = sessionInfo.snapshotWorkspacePath;
    } else {
      const resolved = await resolveSnapshotWorkspaceForIssue(repo, issueNum);
      runPath = resolved.workspacePath;
      cleanup = resolved.cleanupWorkspace;
    }
  }

  try {
    try { await execCommand(`cd ${escapeShell(runPath)} && git rev-parse --git-dir > /dev/null 2>&1`); } catch {
      await githubService.postComment(repo, issueNum, `❌ **Not a git repository**\n\nThe workspace path is not a git repository: \`${runPath}\`\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Not a git repository', details: { runPath } });
      return;
    }

    const statusResult = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
    if (!statusResult.stdout.trim()) {
      await githubService.postComment(repo, issueNum, `ℹ️ **No changes to commit**\n\nThere are no uncommitted changes in the workspace.\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_changes' } });
      return;
    }

    await execCommand(`cd ${escapeShell(runPath)} && git add -A`);
    const statusAfterStage = await execCommand(`cd ${escapeShell(runPath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      await githubService.postComment(repo, issueNum, `ℹ️ **No changes to commit**\n\nNo changes were staged for commit.\n\n<!-- numrh-saas:command-run -->`);
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', skipped: true, reason: 'no_changes_after_stage' } });
      return;
    }

    await execCommand(`cd ${escapeShell(runPath)} && git commit -m ${escapeShell(commitMessage)}`);
    const branchResult = await execCommand(`cd ${escapeShell(runPath)} && git rev-parse --abbrev-ref HEAD`);
    const branchName = branchResult.stdout.trim();
    if (!branchName) throw new Error('Could not determine current branch name');

    try { await execCommand(`cd ${escapeShell(runPath)} && git remote get-url origin`); } catch {
      const remoteUrl = buildGitRemoteUrl(repo, config.githubToken);
      await execCommand(`cd ${escapeShell(runPath)} && git remote add origin ${escapeShell(remoteUrl)} || git remote set-url origin ${escapeShell(remoteUrl)}`);
    }

    try {
      await execCommand(`cd ${escapeShell(runPath)} && git push origin ${escapeShell(branchName)}`);
    } catch (pushError: any) {
      const pushErrorMsg = pushError instanceof Error ? pushError.message : String(pushError);
      await githubService.postComment(repo, issueNum,
        `❌ **Push failed**\n\nError: ${pushErrorMsg}\n\nBranch: \`${branchName}\`\n\n<!-- numrh-saas:command-run -->`
      );
      await commandRunService.markFailed(workspacePath, commandKey, { message: 'Push failed', details: { branchName, error: pushErrorMsg } });
      return;
    }

    await githubService.postComment(repo, issueNum,
      `✅ **Commit and push successful**\n\n- **Commit message:** \`${commitMessage}\`\n- **Branch:** \`${branchName}\`\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'commit-push', branchName, commitMessage, success: true } });
  } catch (err: any) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    await githubService.postComment(repo, issueNum, `❌ **Commit-push failed**\n\nError: ${errorMsg}\n\n<!-- numrh-saas:command-run -->`);
    await commandRunService.markFailed(workspacePath, commandKey, { message: errorMsg, details: { runPath } });
  } finally {
    if (cleanup && runPath && runPath !== workspacePath) {
      await workspaceSnapshot.cleanup(runPath, workspacePath);
    }
  }
}
