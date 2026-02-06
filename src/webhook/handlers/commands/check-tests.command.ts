/**
 * /check and /tests command handler
 */

import { container } from '../../../container.js';
import { logger } from '../../../utils/logger.js';
import { stripMentionAndCommand, truncateForGitHub } from '../../utils/webhook.helpers.js';
import { resolveSnapshotWorkspaceForIssue, runAllowlistedChecks, createPRCheckoutSnapshot } from '../../utils/activity-wrappers.js';
import type { CmdContext } from './types.js';

export async function handleCheckTestsCommand(ctx: CmdContext & { command: string }): Promise<void> {
  const { repo, issueNum, workspacePath, isPR, commandKey, comment, command } = ctx;
  const githubService = container.github;
  const commandRunService = container.commandRunService;
  const workspaceSnapshot = container.workspaceSnapshot;

  const extra = stripMentionAndCommand(comment?.body || '');
  const wantsFull = /\bfull\b/i.test(extra);
  const mode = command === '/check' ? 'check' : wantsFull ? ('tests-full' as const) : ('tests-default' as const);

  let runPath = workspacePath;
  let cleanup = false;
  try {
    if (isPR) {
      runPath = await createPRCheckoutSnapshot(repo, issueNum, workspacePath);
      cleanup = true;
    } else {
      const resolved = await resolveSnapshotWorkspaceForIssue(repo, issueNum);
      runPath = resolved.workspacePath;
      cleanup = resolved.cleanupWorkspace;
    }

    const startedAt = Date.now();
    const result = await runAllowlistedChecks({ cwd: runPath, mode, timeoutMs: 10 * 60 * 1000 });
    const durationMs = Date.now() - startedAt;

    const lines = [
      result.ok ? '✅ **Checks passed**' : '❌ **Checks failed**', '',
      `Command: \`${command}\`${command === '/tests' ? (wantsFull ? ' (full)' : ' (default)') : ''}`,
      `Workspace: \`${runPath.split('/').pop() || runPath}\``,
      `Duration: ${Math.round(durationMs / 1000)}s`, '', '### Output (truncated)',
      ...result.steps.flatMap((s) => [`#### ${s.ok ? '✅' : '❌'} ${s.label}`, '```', truncateForGitHub([s.stdout, s.stderr].filter(Boolean).join('\n\n'), 12000), '```']),
      '', '<!-- numrh-saas:command-run -->',
    ];

    await githubService.postComment(repo, issueNum, truncateForGitHub(lines.join('\n')));
    if (result.ok) {
      await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: command.slice(1), ok: true, mode, durationMs } });
    } else {
      await commandRunService.markFailed(workspacePath, commandKey, { message: `${command} failed`, details: { mode, durationMs } });
    }
  } finally {
    if (cleanup && runPath && runPath !== workspacePath) {
      await workspaceSnapshot.cleanup(runPath, workspacePath);
    }
  }
}
