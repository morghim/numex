/**
 * /lint command handler
 */

import { container } from '../../../container.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
import type { CmdContext } from './types.js';

export async function handleLintCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  const { lintWorkflow } = await import('../../../temporal/workflows/lint.workflow.js');
  const { startTemporalWorkflow, workflowId: makeWorkflowId } = await import('../../../temporal/start-workflow.js');
  const id = makeWorkflowId('lint', repo.replace('/', '_'), issueNum);
  await startTemporalWorkflow({
    workflow: lintWorkflow,
    workflowId: id,
    args: [{ repo, issueNum, workspacePath, isPR }],
  });
  await githubService.postComment(repo, issueNum, commandRunComment(`🔍 **Lint started**\n\nWorkflow ID: \`${id}\`\n\nResults will be posted when the run finishes.`));
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'lint', workflowId: id } });
}
