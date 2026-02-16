/**
 * /build-and-fix command handler
 */

import { container } from '../../../container.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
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
      commandRunComment(`⚠️ **Build-and-fix failed**\n\nProject not found for workspace or repo \`${repo}\`.`)
    );
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'build-and-fix', error: 'project_not_found' } });
    return;
  }

  const { buildAndFixWorkflow } = await import('../../../temporal/workflows/build-and-fix.workflow.js');
  const { startTemporalWorkflow, workflowId: makeWorkflowId } = await import('../../../temporal/start-workflow.js');
  const id = makeWorkflowId('build-and-fix', repo.replace(/\//g, '-'), issueNum);
  await startTemporalWorkflow({
    workflow: buildAndFixWorkflow,
    workflowId: id,
    args: [{ repo, issueNum, workspacePath, isPR }],
  });
  await githubService.postComment(repo, issueNum,
    commandRunComment(`🔨 **Build-and-fix started**\n\nWorkflow ID: \`${id}\`\n\nRuns \`yarn build\`; if it fails, the agent will fix the code and may open a PR.`)
  );
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'build-and-fix', workflowId: id } });
}
