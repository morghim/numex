/**
 * Comment and issue helpers for GitHub service
 */

import { logger } from '../../utils/logger.js';
import { execCommand, escapeShell } from '../../utils/shell.js';
import { withTempFile } from '../../utils/temp-file.js';

export async function postComment(repo: string, issueNum: number, body: string): Promise<void> {
  try {
    const tmp = await withTempFile(body, `gh-issue-${issueNum}`);
    try {
      const cmd = `gh issue comment ${issueNum} --repo ${repo} --body-file ${escapeShell(tmp.filePath)}`;
      await execCommand(cmd);
    } finally {
      await tmp.cleanup();
    }
    logger.info(`✅ Posted comment to Issue #${issueNum}`);
  } catch (e: unknown) {
    const err = e as Error & { stdout?: string; stderr?: string };
    logger.error('❌ Error posting GitHub comment:', e);
    logger.error('Command output:', err.stdout || err.stderr || err.message);
  }
}

export async function listIssuesWithParentLink(
  repo: string,
  parentIssueNumber: number
): Promise<Array<{ number: number; title: string }>> {
  try {
    const q = `repo:${repo} "Parent: #${parentIssueNumber}" is:issue is:open`;
    const cmd = `gh api "search/issues?q=${encodeURIComponent(q)}&per_page=100" --jq '.items[] | {number: .number, title: .title}'`;
    const result = await execCommand(cmd);
    if (!result.stdout?.trim()) return [];
    const lines = result.stdout.trim().split('\n');
    const out: Array<{ number: number; title: string }> = [];
    for (const line of lines) {
      try {
        const obj = JSON.parse(line) as { number?: number; title?: string };
        if (typeof obj?.number === 'number' && typeof obj?.title === 'string') {
          out.push({ number: obj.number, title: obj.title });
        }
      } catch {
        // skip
      }
    }
    return out;
  } catch (e: unknown) {
    logger.warn('⚠️ Could not list issues with parent link (idempotency check skipped)', {
      repo,
      parentIssueNumber,
      error: (e as Error)?.message ?? e,
    });
    return [];
  }
}

export async function createIssue(repo: string, title: string, body: string): Promise<number | undefined> {
  try {
    const tmp = await withTempFile(body, 'gh-issue-create');
    try {
      const cmd = `gh issue create --repo ${escapeShell(repo)} --title ${escapeShell(title)} --body-file ${escapeShell(tmp.filePath)}`;
      const result = await execCommand(cmd);
      const match = result.stdout?.match(/issues\/(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        logger.info(`✅ Created issue #${num} in ${repo}`);
        return num;
      }
    } finally {
      await tmp.cleanup();
    }
  } catch (e: unknown) {
    const err = e as Error & { stdout?: string; stderr?: string };
    logger.error('❌ Error creating GitHub issue:', e);
    logger.error('Command output:', err.stdout || err.stderr || err.message);
  }
  return undefined;
}

export async function addIssueLabel(repo: string, issueNum: number, label: string): Promise<void> {
  try {
    const cmd = `gh issue edit ${issueNum} --repo ${escapeShell(repo)} --add-label ${escapeShell(label)}`;
    await execCommand(cmd);
    logger.info(`✅ Added label "${label}" to #${issueNum} in ${repo}`);
  } catch (e: unknown) {
    logger.warn(`⚠️ Could not add label to issue (non-fatal): ${(e as Error)?.message ?? e}`);
  }
}

export async function postPRComment(repo: string, prNumber: number, body: string): Promise<void> {
  try {
    const tmp = await withTempFile(body, `gh-pr-${prNumber}`);
    try {
      const cmd = `gh pr comment ${prNumber} --repo ${repo} --body-file ${escapeShell(tmp.filePath)}`;
      await execCommand(cmd);
    } finally {
      await tmp.cleanup();
    }
    logger.info(`✅ Posted comment to PR #${prNumber}`);
  } catch (e: unknown) {
    const err = e as Error & { stdout?: string; stderr?: string };
    logger.error('❌ Error posting PR comment:', e);
    logger.error('Command output:', err.stdout || err.stderr || err.message);
  }
}

export async function postErrorComment(repo: string, issueNum: number, error: Error | string): Promise<void> {
  const errorMsg = error instanceof Error ? error.message : String(error);
  const body = `❌ **Error:**\n\n${errorMsg}\n\nPlease check the server logs for more details.`;
  await postComment(repo, issueNum, body);
}
