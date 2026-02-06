/**
 * PR Review Activities
 * Run enhanced PR review, verify submission, submit fallback review, mark command done.
 */

import { logger } from '../../utils/logger.js';
import { execCommand } from '../../utils/shell.js';
import { githubService } from '../../services/github.js';
import { commandRunService } from '../../services/command-run.service.js';
import * as githubActivities from './github.activities.js';

/** Serializable review result for workflow (no Map/Set/class instances) */
export interface PRReviewResultSerializable {
  approved: boolean;
  summary: string;
  reviewBody: string | null;
  comments: Array<{ path: string; line: number; body: string; severity: string }>;
  inlineComments: Array<{
    path: string;
    line: number;
    body: string;
    side: 'RIGHT' | 'LEFT';
    beforeCode?: string;
    afterCode?: string;
    contextBefore?: string[];
    contextAfter?: string[];
  }>;
  businessLogicIssues: Array<{ file: string; line: number; description: string; severity: string }>;
  codeQualityIssues: Array<{ file: string; line: number; description: string; severity: string }>;
  securityIssues: Array<{ file: string; line: number; description: string; severity: string }>;
  technicalIssues: Array<{ file: string; line: number; description: string; severity: string }>;
  todoCoverage?: {
    totalTodos: number;
    coveredTodos: number;
    missingTodos: Array<{
      id: string;
      title: string;
      description: string | null;
      priority: string;
      reason: string;
      suggestedFiles?: string[];
    }>;
    coveredTodosList: Array<{ id: string; title: string; priority: string }>;
  };
}

/**
 * Run enhanced PR review with agent (GitHub MCP).
 * Returns serializable review result and agent start time for verification.
 */
export async function runPRReviewWithAgentActivity(
  repo: string,
  prNumber: number,
  snapshotPath: string
): Promise<{ review: PRReviewResultSerializable; agentStartTime: number }> {
  logger.info(`🔨 [Activity] Running PR review with agent`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   PR #: ${prNumber}`);
  logger.info(`   Snapshot: ${snapshotPath}`);

  const agentStartTime = Date.now();
  const { enhancedPRReviewer } = await import('../../services/pr-reviewer-enhanced.js');
  const review = await enhancedPRReviewer.reviewPullRequestWithAgent(repo, prNumber, snapshotPath);

  const serializable: PRReviewResultSerializable = {
    approved: review.approved,
    summary: review.summary ?? '',
    reviewBody: review.reviewBody ?? null,
    comments: (review.comments ?? []).map((c) => ({
      path: c.path,
      line: c.line,
      body: c.body,
      severity: c.severity,
    })),
    inlineComments: (review.inlineComments ?? []).map((c) => ({
      path: c.path,
      line: c.line,
      body: c.body,
      side: c.side ?? 'RIGHT',
      beforeCode: c.beforeCode,
      afterCode: c.afterCode,
      contextBefore: c.contextBefore,
      contextAfter: c.contextAfter,
    })),
    businessLogicIssues: review.businessLogicIssues ?? [],
    codeQualityIssues: review.codeQualityIssues ?? [],
    securityIssues: review.securityIssues ?? [],
    technicalIssues: review.technicalIssues ?? [],
    todoCoverage: review.todoCoverage,
  };
  return { review: serializable, agentStartTime };
}

/**
 * Verify if agent submitted a PR review via GitHub MCP.
 * Returns serializable result for the workflow.
 */
export async function verifyPRReviewSubmissionActivity(
  repo: string,
  prNumber: number,
  agentStartTime: number
): Promise<{
  submitted: boolean;
  reviewUrl: string | null;
  reviewId: number | null;
  reviewEvent: string | null;
}> {
  logger.info(`🔨 [Activity] Verifying PR review submission`);
  try {
    // Wait for GitHub API eventual consistency before checking for the review.
    // Configurable via PR_REVIEW_VERIFY_DELAY_MS (default 3s).
    const delayMs = parseInt(process.env.PR_REVIEW_VERIFY_DELAY_MS || '3000', 10);
    await new Promise((resolve) => setTimeout(resolve, delayMs));

    let botUsername: string | null = null;
    try {
      const userResult = await execCommand('gh api user --jq .login');
      botUsername = userResult.stdout.trim();
    } catch {
      // ignore
    }

    const reviewsResult = await execCommand(
      `gh api repos/${repo}/pulls/${prNumber}/reviews --jq 'sort_by(.submitted_at) | reverse | .[0:10]'`
    );
    const recentReviews = JSON.parse(reviewsResult.stdout || '[]') as Array<{
      id: number;
      html_url?: string;
      submitted_at?: string;
      state?: string;
      body?: string;
      user?: { login?: string };
    }>;

    if (!Array.isArray(recentReviews) || recentReviews.length === 0) {
      return { submitted: false, reviewUrl: null, reviewId: null, reviewEvent: null };
    }

    const now = Date.now();
    const maxAge = 10 * 60 * 1000;

    for (const review of recentReviews) {
      if (!review.submitted_at || !review.user || review.state === 'PENDING') continue;
      const reviewTime = new Date(review.submitted_at).getTime();
      const isAfterStart = reviewTime >= agentStartTime;
      const isFromBot = botUsername ? review.user.login === botUsername : true;
      const isRecent = now - reviewTime < maxAge;
      const isSubmitted = review.state !== 'PENDING' && review.state !== 'DISMISSED';

      if (isAfterStart && isFromBot && isRecent && isSubmitted) {
        const hasExpectedContent =
          review.body?.includes('Business Logic Review') ||
          review.body?.includes('Code Quality Review') ||
          review.body?.includes('Security Review') ||
          review.body?.includes('Technical Review') ||
          review.body?.includes('Comprehensive Review') ||
          review.body?.includes('Todo Coverage');

        if (hasExpectedContent || !botUsername) {
          const reviewEvent =
            review.state === 'APPROVED'
              ? 'APPROVE'
              : review.state === 'CHANGES_REQUESTED'
                ? 'REQUEST_CHANGES'
                : review.state === 'COMMENTED'
                  ? 'COMMENT'
                  : null;
          return {
            submitted: true,
            reviewUrl: review.html_url ?? null,
            reviewId: review.id,
            reviewEvent,
          };
        }
      }
    }

    return { submitted: false, reviewUrl: null, reviewId: null, reviewEvent: null };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.warn(`⚠️ Could not verify review submission: ${msg}`);
    return { submitted: false, reviewUrl: null, reviewId: null, reviewEvent: null };
  }
}

/**
 * Submit PR review (body + optional inline comments).
 * Returns URL and ID for the workflow.
 */
export async function submitPRReviewActivity(
  repo: string,
  prNumber: number,
  body: string,
  event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT',
  inlineComments: Array<{ path: string; line: number; body: string; side?: 'RIGHT' | 'LEFT' }>
): Promise<{ url: string | null; id: number | null }> {
  logger.info(`🔨 [Activity] Submitting PR review`);
  try {
    const result = await githubService.submitPRReview(repo, prNumber, body, event, inlineComments);
    return { url: result.url, id: result.id };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to submit PR review: ${errorMessage}`);
    // Return null values so the workflow can try the fallback (e.g. retry without inline comments)
    return { url: null, id: null };
  }
}

/**
 * Mark command run as done (idempotency).
 */
export async function markCommandRunDoneActivity(
  workspacePath: string,
  commandKey: string,
  result: { url?: string | null; json?: Record<string, unknown> | null }
): Promise<void> {
  await commandRunService.markDone(workspacePath, commandKey, result);
}

/**
 * Get PR diff line map as plain object (filename -> line numbers).
 * Workflow-safe: Map/Set are not JSON-serializable.
 */
export async function getPRDiffLineMapSerializableActivity(
  repo: string,
  prNumber: number
): Promise<Record<string, number[]>> {
  const map = await githubActivities.getPRDiffLineMapActivity(repo, prNumber);
  return Object.fromEntries([...map.entries()].map(([k, v]) => [k, [...v]]));
}

/**
 * Get PR diff with context as plain object (filename -> array of changes).
 * Workflow-safe: Map is not JSON-serializable.
 */
export async function getPRDiffWithContextSerializableActivity(
  repo: string,
  prNumber: number,
  contextLines: number
): Promise<
  Record<
    string,
    Array<{
      line: number;
      oldLine?: string;
      newLine?: string;
      oldLineNumber?: number;
      newLineNumber: number;
      contextBefore: string[];
      contextAfter: string[];
      changeType: 'added' | 'deleted' | 'modified';
    }>
  >
> {
  const map = await githubActivities.getPRDiffWithContextActivity(repo, prNumber, contextLines);
  return Object.fromEntries([...map.entries()]);
}
