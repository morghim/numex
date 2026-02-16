/**
 * /fix-validate command handler
 * Loads the most recent /validate-implementation result for this issue/PR and starts agent to fix reported gaps.
 * Includes the validation run time (runAt) in the comment when available so users can see if the fix is based on an older validation (stale validate).
 */

import { container } from '../../../container.js';
import { parseValidateImplementationResult } from '../../../contracts/validate-implementation.contract.js';
import { commandRunComment } from '../../utils/webhook.helpers.js';
import { startAgentWorkflowForIssue } from '../workflow.handler.js';
import type { CmdContext } from './types.js';

export async function handleFixValidateCommand(ctx: CmdContext): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey, issue } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;

  const targetType = isPR ? ('pr' as const) : ('issue' as const);
  const recent = await commandRunService.getRecentByTargetAndCommand(workspacePath, {
    repo,
    targetType,
    targetNumber: issueNum,
    command: '/validate-implementation',
    limit: 1,
  });

  const run = recent[0];
  const result = run?.resultJson ? parseValidateImplementationResult(run.resultJson) : null;

  if (!result || result.kind !== 'validate-implementation') {
    await githubService.postComment(
      repo,
      issueNum,
      commandRunComment(`⚠️ **Run /validate-implementation first**\n\nNo validation result found for this ${isPR ? 'PR' : 'issue'}. Comment \`@numrh-saas /validate-implementation\` to check if the implementation covers the requirements, then run \`/fix-validate\` to fix any gaps.`)
    );
    await commandRunService.markDone(workspacePath, commandKey, {
      url: null,
      json: { kind: 'fix-validate', skipped: true, reason: 'no_prior_validate' },
    });
    return;
  }

  const gapLines = result.gaps.length > 0
    ? result.gaps.map((g) => `- ${g.description}${g.file ? ` (${g.file})` : ''}${g.suggestedFix ? `\n  Suggested: ${g.suggestedFix}` : ''}`).join('\n')
    : '';
  const promptOverride = [
    'Fix the following gaps from the implementation validation. Address each item so the implementation fully covers the issue requirements.',
    '',
    '**Validation summary:**',
    result.coverageReport,
    '',
    gapLines ? '**Gaps to fix:**\n' + gapLines : 'No gaps reported; improve implementation as needed.',
  ].join('\n');

  const workflowId = await startAgentWorkflowForIssue(
    repo,
    issueNum,
    issue ?? { number: issueNum, title: '', body: '' },
    promptOverride,
    '/fix-validate',
    workspacePath
  );

  // Stale validate: show when the validation ran so users know how old the gaps are
  const runAtNote = result.runAt ? ` (validation run: ${result.runAt})` : '';
  await githubService.postComment(
    repo,
    issueNum,
    commandRunComment(`🤖 **Fix-validate started**${runAtNote}\n\nWorkflow ID: \`${workflowId}\`\n\nThe agent will address the ${result.gaps.length} gap(s) from the last /validate-implementation.`)
  );
  await commandRunService.markDone(workspacePath, commandKey, {
    url: null,
    json: { kind: 'fix-validate', workflowId, gapCount: result.gaps.length },
  });
}
