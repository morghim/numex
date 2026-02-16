/**
 * /validate-implementation command handler
 * Starts Temporal validate-implementation workflow; workflow persists result for /fix-validate.
 */

import { container } from '../../../container.js';
import type { CmdContext } from './types.js';

export async function handleValidateImplementationCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;

  const { createTemporalClient } = await import('../../../temporal/client.js');
  const { validateImplementationWorkflow } = await import('../../../temporal/workflows/validate-implementation.workflow.js');
  const { getTemporalConfig } = await import('../../../config/temporal.config.js');

  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const workflowId = `validate-impl-${issueNum}-${Date.now()}`;

  await temporalClient.workflow.start(validateImplementationWorkflow, {
    taskQueue: temporalCfg.taskQueue,
    workflowId,
    args: [
      {
        repo,
        issueNumber: issueNum,
        isPR,
        workspacePath,
        commandKey,
      },
    ],
  });

  await githubService.postComment(
    repo,
    issueNum,
    `🔍 **Validate implementation started**\n\nWorkflow ID: \`${workflowId}\`\n\nThe workflow will check if the implementation covers the issue requirements and post the result here. Run \`@numrh-saas /fix-validate\` after to fix any reported gaps.\n\n<!-- numrh-saas:command-run -->`
  );
}
