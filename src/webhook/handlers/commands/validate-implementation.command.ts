/**
 * /validate-implementation command handler
 * Starts Temporal validate-implementation workflow; workflow persists result for /fix-validate.
 */

import { container } from '../../../container.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
import type { CmdContext } from './types.js';

export async function handleValidateImplementationCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  const { validateImplementationWorkflow } = await import('../../../temporal/workflows/validate-implementation.workflow.js');
  const { startTemporalWorkflow, workflowId: makeWorkflowId } = await import('../../../temporal/start-workflow.js');

  const id = makeWorkflowId('validate-impl', issueNum);

  await startTemporalWorkflow({
    workflow: validateImplementationWorkflow,
    workflowId: id,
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
    commandRunComment(`🔍 **Validate implementation started**\n\nWorkflow ID: \`${id}\`\n\nThe workflow will check if the implementation covers the issue requirements and post the result here. Run \`@numrh-saas /fix-validate\` after to fix any reported gaps.`)
  );
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'validate-implementation', workflowId: id } });
}
