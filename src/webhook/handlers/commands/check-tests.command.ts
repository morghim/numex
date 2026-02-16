/**
 * /check and /tests command handler
 * Routes through Temporal workflow for proper timeout handling, retries, and observability.
 */

import { container } from '../../../container.js';
import { logger } from '../../../utils/logger.js';
import { stripMentionAndCommand, commandRunComment } from '../../utils/webhook.helpers.js';
import type { CmdContext } from './types.js';

export async function handleCheckTestsCommand(ctx: CmdContext & { command: string }): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey, comment, command } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  const extra = stripMentionAndCommand(comment?.body || '');
  const wantsFull = /\bfull\b/i.test(extra);
  const mode = command === '/check' ? 'check' : wantsFull ? ('tests-full' as const) : ('tests-default' as const);

  try {
    const { checkTestsWorkflow } = await import('../../../temporal/workflows/check-tests.workflow.js');
    const { startTemporalWorkflow, workflowId: makeWorkflowId } = await import('../../../temporal/start-workflow.js');
    const id = makeWorkflowId('check-tests', repo.replace(/\//g, '-'), issueNum);

    await startTemporalWorkflow({
      workflow: checkTestsWorkflow,
      workflowId: id,
      args: [{
        repo,
        issueNum,
        workspacePath,
        isPR,
        mode,
        command,
      }],
    });

    await githubService.postComment(
      repo,
      issueNum,
      commandRunComment(`🔨 **${command} started**\n\nWorkflow ID: \`${id}\`\nMode: \`${mode}\`\n\nResults will be posted when the run finishes.`)
    );

    await commandRunService.markDone(workspacePath, commandKey, {
      url: null,
      json: { kind: command.slice(1), workflowId: id, mode },
    });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ Failed to start ${command} workflow: ${errorMessage}`);

    await githubService.postComment(
      repo,
      issueNum,
      commandRunComment(`❌ **Failed to start ${command}**\n\n\`\`\`\n${errorMessage}\n\`\`\``)
    );

    await commandRunService.markFailed(workspacePath, commandKey, {
      message: `${command} workflow start failed`,
      details: { error: errorMessage },
    });
  }
}
