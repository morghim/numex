/**
 * /build-and-fix command handler
 */

import { container } from '../../../container.js';
import { logger } from '../../../utils/logger.js';
import type { CmdContext } from './types.js';

export async function handleBuildAndFixCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;
  const projectService = container.projectService;

  let project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) project = await projectService.getProjectByGithubRepo(repo);
  if (!project) {
    await githubService.postComment(repo, issueNum,
      `⚠️ **Build-and-fix failed**\n\nProject not found for workspace or repo \`${repo}\`.\n\n<!-- numrh-saas:command-run -->`
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'build-and-fix', error: 'project_not_found' } });
    return;
  }

  const { createTemporalClient } = await import('../../../temporal/client.js');
  const { getTemporalConfig } = await import('../../../config/temporal.config.js');
  const { buildAndFixWorkflow } = await import('../../../temporal/workflows/build-and-fix.workflow.js');
  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const workflowId = `build-and-fix-${repo.replace(/\//g, '-')}-${issueNum}-${Date.now()}`;
  await temporalClient.workflow.start(buildAndFixWorkflow, { taskQueue: temporalCfg.taskQueue, workflowId, args: [{ repo, issueNum, workspacePath, isPR }] });
  await githubService.postComment(repo, issueNum,
    `🔨 **Build-and-fix started**\n\nWorkflow ID: \`${workflowId}\`\n\nRuns \`yarn build\`; if it fails, the agent will fix the code and may open a PR.\n\n<!-- numrh-saas:command-run -->`
  );
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'build-and-fix', workflowId } });
}
