/**
 * Mention Command Handler (Dispatcher)
 *
 * Handles bot mention commands (e.g., @numrh-saas /review, /plan, /fix, etc.).
 * Dispatches via the command registry (Issue #83) so built-in and plugin commands
 * share the same pipeline (idempotency, comment replies, tracking).
 */

import { container } from '../../container.js';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import type { MentionCommandPayload } from '../webhook.types.js';
import {
  parseMentionCommand,
  isBotUser,
  formatAlreadyProcessed,
  formatProcessing,
  formatStatus,
  formatHelp,
} from '../utils/webhook.helpers.js';
import { buildCommandKey } from '../../services/command-run.service.js';
import { getCommand } from '../command-registry.js';

// Ensure built-in commands are registered (side effect of importing index)
import './commands/index.js';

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

  const entry = getCommand(parsed.command);
  if (!entry) {
    logger.warn(`Unknown command: ${parsed.command}`);
    return;
  }

  const ctx = {
    repo,
    issueNum,
    workspacePath,
    isPR,
    commandKey,
    comment,
    issue,
    providedWorkspacePath,
    command: parsed.command,
  };

  try {
    await entry.handler(ctx);
  } catch (err: any) {
    const message = err instanceof Error ? err.message : String(err);
    await commandRunService.markFailed(workspacePath, commandKey, { message });
    await githubService.postComment(repo, issueNum,
      `❌ **Command failed**\n\nCommand: \`${parsed.command}\`\nError: ${message}\n\n<!-- numrh-saas:command-run -->`
    );
  }
}
