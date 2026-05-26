/**
 * /diff-summary command handler
 */

import { container } from '../../../container.js';
import { getPRFilesSummary } from '../../utils/activity-wrappers.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
import type { CmdContext } from './types.js';

export async function handleDiffSummaryCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  if (!isPR) {
    await githubService.postComment(repo, issueNum, commandRunComment('⚠️ **/diff-summary is for PRs only**'));
    await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'diff-summary', skipped: true } });
    return;
  }

  const summary = await getPRFilesSummary(repo, issueNum);
  const top = summary.files.slice(0, 25).map((f) => `- \`${f.filename}\` (${f.status}) +${f.additions} -${f.deletions}`).join('\n');
  const body = commandRunComment(`## Diff summary\n\n- Files: **${summary.totalFiles}**\n- Additions: **${summary.totalAdditions}**\n- Deletions: **${summary.totalDeletions}**\n\n### Files (top)\n${top || '- (none)'}`);
  await githubService.postComment(repo, issueNum, body);
  await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'diff-summary', totals: summary } });
}
