/**
 * /lint command handler
 */

import { container } from '../../../container.js';
import { logger } from '../../../utils/logger.js';
import type { CmdContext } from './types.js';

export async function handleLintCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  const { createTemporalClient } = await import('../../../temporal/client.js');
  const { getTemporalConfig } = await import('../../../config/temporal.config.js');
  const { lintWorkflow } = await import('../../../temporal/workflows/lint.workflow.js');
  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const workflowId = `lint-${repo.replace('/', '_')}-${issueNum}-${Date.now()}`;
  await temporalClient.workflow.start(lintWorkflow, { taskQueue: temporalCfg.taskQueue, workflowId, args: [{ repo, issueNum, workspacePath, isPR }] });
  await githubService.postComment(repo, issueNum, `🔍 **Lint started**\n\nWorkflow ID: \`${workflowId}\`\n\nResults will be posted when the run finishes.\n\n<!-- numrh-saas:command-run -->`);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'lint', workflowId } });
}
