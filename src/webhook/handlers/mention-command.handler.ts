/**
 * Mention Command Handler (Dispatcher)
 *
 * Handles bot mention commands (e.g., @numrh-saas /review, /plan, /fix, etc.).
 * This module parses the command and dispatches to individual command handlers
 * in the ./commands/ directory.
 */

import { container } from '../../container.js';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import type { MentionCommandPayload } from '../webhook.types.js';
import {
  parseMentionCommand,
  stripMentionAndCommand,
  isBotUser,
  formatAlreadyProcessed,
  formatProcessing,
  formatStatus,
  formatHelp,
} from '../utils/webhook.helpers.js';
import { planValidationService } from '../../services/plan-validation.service.js';
import { buildCommandKey, getCommandKeyCommand } from '../../services/command-run.service.js';
import type { CommandType } from '../../database/repositories/command-run.repository.js';

// Import all command handlers from the commands directory
import {
  handlePlanCommand,
  handleContinueCommand,
  handleImplementCommand,
  handleReviewCommand,
  handleDiffSummaryCommand,
  handleCheckTestsCommand,
  handleRefactorCommand,
  handleLintCommand,
  handleBuildAndFixCommand,
  handleSecurityCommand,
  handleAgentNLCommand,
  handleFixCommand,
  handleFixPRCommand,
  handleValidateImplementationCommand,
  handleFixValidateCommand,
  handleCommitPushCommand,
} from './commands/index.js';

/**
 * Handle mention commands from issue comments.
 */
export async function handleMentionCommandFromIssueComment(payload: MentionCommandPayload): Promise<void> {
  const { repo, issue, comment, workspacePath: providedWorkspacePath } = payload;
  const issueNum = issue.number;

  const githubService = container.github;
  const commandRunService = container.commandRunService;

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

  // /help — show available commands
  if (parsed.command === '/help') {
    await githubService.postComment(repo, issueNum, formatHelp());
    return;
  }

  // /approve-plan and /reject-plan — human validation path (Issue #90): update stored plan validation result
  if (parsed.command === '/approve-plan' || parsed.command === '/reject-plan') {
    const { projectService, taskService } = container;
    const result = parsed.command === '/approve-plan' ? 'approved' : 'rejected';
    const reason = stripMentionAndCommand(comment.body || '') || undefined;
    const project = await projectService.getProjectByWorkspace(workspacePath);
    if (!project) {
      await githubService.postComment(repo, issueNum,
        `⚠️ **Plan validation**\n\nProject not found for workspace. Cannot update validation result.\n\n<!-- numrh-saas:command-run -->`);
      return;
    }
    const tasks = await taskService.getTasksByProject(workspacePath);
    const task = tasks.find((t) => t.githubIssueNumber === issueNum);
    if (!task) {
      await githubService.postComment(repo, issueNum,
        `⚠️ **Plan validation**\n\nNo task found for this issue. Run planning first (e.g. \`/proceed-to-plan\`), then approve or reject.\n\n<!-- numrh-saas:command-run -->`);
      return;
    }
    const updated = await planValidationService.updateResult(workspacePath, project.project.id, task.id, result, reason || null);
    if (updated) {
      await githubService.postComment(repo, issueNum,
        `✅ **Plan validation**\n\nResult: **${result}**${reason ? `\nReason: ${reason}` : ''}\n\nCreate-issues can now run when approved.\n\n<!-- numrh-saas:command-run -->`);
    } else {
      await githubService.postComment(repo, issueNum,
        `⚠️ **Plan validation**\n\nNo plan validation record found for this task. Run planning first, then approve or reject.\n\n<!-- numrh-saas:command-run -->`);
    }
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
    (parsed as Record<string, unknown>).command = last.command;
    (parsed as Record<string, unknown>).__commandKeyOverride = rerunKey;
  }

  const commandKeyOverride = (parsed as Record<string, unknown>).__commandKeyOverride as string | undefined;
  // Reuse same command-run key for /plan and /proceed-to-plan (Issue #90 idempotency; no duplicate unless force)
  const keyCommand = getCommandKeyCommand(parsed.command as CommandType);
  const baseKey = buildCommandKey(repo, targetType, targetNumber, keyCommand);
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
      case '/proceed-to-plan':
        await handlePlanCommand({ repo, issueNum, workspacePath, isPR, comment, commandKey, issue, command: parsed.command });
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
      case '/fix-pr':
        await handleFixPRCommand({ repo, issueNum, workspacePath, isPR, commandKey });
        return;
      case '/validate-implementation':
        await handleValidateImplementationCommand({ repo, issueNum, workspacePath, isPR, commandKey, issue });
        return;
      case '/fix-validate':
        await handleFixValidateCommand({ repo, issueNum, workspacePath, isPR, commandKey, issue });
        return;
      case '/commit-push':
        await handleCommitPushCommand({ repo, issueNum, workspacePath, isPR, comment, commandKey });
        return;
      default:
        logger.warn(`Unknown command: ${parsed.command}`);
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await commandRunService.markFailed(workspacePath, commandKey, { message });
    await githubService.postComment(repo, issueNum,
      `❌ **Command failed**\n\nCommand: \`${parsed.command}\`\nError: ${message}\n\n<!-- numrh-saas:command-run -->`
    );
  }
}
