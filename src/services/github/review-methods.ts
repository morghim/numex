/**
 * PR review submission helpers
 */

import { logger } from '../../utils/logger.js';
import { execCommand, escapeShell } from '../../utils/shell.js';
import { withTempFile } from '../../utils/temp-file.js';

export async function submitPRReview(
  repo: string,
  prNumber: number,
  body: string,
  event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT' = 'REQUEST_CHANGES',
  inlineComments?: Array<{ path: string; line: number; body: string; side?: 'RIGHT' | 'LEFT' }>
): Promise<{ url: string | null; id: number | null }> {
  try {
    const payload = JSON.stringify(
      {
        event,
        body,
        comments: (inlineComments || []).map((c) => ({
          path: c.path,
          line: c.line,
          side: c.side || 'RIGHT',
          body: c.body,
        })),
      },
      null,
      0
    );
    const tmp = await withTempFile(payload, `gh-review-${prNumber}`);
    let result;
    try {
      const cmd = `gh api -X POST repos/${repo}/pulls/${prNumber}/reviews --input ${escapeShell(tmp.filePath)}`;
      const reviewToken = process.env.GITHUB_REVIEW_TOKEN || process.env.GITHUB_TOKEN;
      result = await execCommand(cmd, {
        env: { ...process.env, GH_TOKEN: reviewToken },
      });
    } finally {
      await tmp.cleanup();
    }
    const parsed = JSON.parse(result.stdout || '{}');
    return {
      url: parsed.html_url || null,
      id: typeof parsed.id === 'number' ? parsed.id : null,
    };
  } catch (e: unknown) {
    const err = e as Error & { stdout?: string; stderr?: string };
    logger.error('❌ Error submitting PR review:', e);
    logger.error('Command output:', err.stdout || err.stderr || err.message);
    const err2 = new Error(`Failed to submit PR review: ${(e as Error).message || e}`);
    (err2 as Error & { cause?: unknown }).cause = e;
    throw err2;
  }
}

export async function submitRequestChangesReview(
  repo: string,
  prNumber: number,
  body: string,
  inlineComments?: Array<{ path: string; line: number; body: string; side?: 'RIGHT' | 'LEFT' }>
): Promise<{ url: string | null; id: number | null }> {
  return submitPRReview(repo, prNumber, body, 'REQUEST_CHANGES', inlineComments);
}
