/**
 * /fix-pr command handler
 * Reads review comments on a PR, runs the agent to fix them, and pushes fixes.
 */

import { container } from '../../../container.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
import type { CmdContext } from './types.js';

export async function handleFixPRCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  if (!isPR) {
    await githubService.postComment(
      repo,
      issueNum,
      commandRunComment('⚠️ **/fix-pr is for Pull Requests only**\n\nPlease run this command on a PR comment thread.')
    );
    await commandRunService.markDone(workspacePath, commandKey, {
      url: null,
      json: { kind: 'fix-pr', skipped: true, reason: 'not_a_pr' },
    });
    return;
  }

  const prNumber = issueNum;
  const { prFixWorkflow } = await import('../../../temporal/workflows/pr-fix.workflow.js');
  const { startTemporalWorkflow, workflowId: makeWorkflowId } = await import('../../../temporal/start-workflow.js');
  const id = makeWorkflowId('pr-fix', repo.replace(/\//g, '-'), prNumber);

  await startTemporalWorkflow({
    workflow: prFixWorkflow,
    workflowId: id,
    args: [{ repo, prNumber, workspacePath, commandKey }],
  });

  await githubService.postComment(
    repo,
    issueNum,
    commandRunComment(`🔧 **PR fix workflow started**\n\nReading review comments and applying fixes. You'll get a comment when done.\n\nWorkflow ID: \`${id}\``)
  );
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'fix-pr', workflowId: id } });
}
