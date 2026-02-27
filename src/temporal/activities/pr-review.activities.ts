/**
 * PR Review Activities
 * Run enhanced PR review, verify submission, submit fallback review, mark command done.
 */

import * as fs from 'fs';
import * as path from 'path';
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

/** Serializable pre-review finding (ESLint, Semgrep, etc.). */
export interface PreReviewFinding {
  tool: string;
  path: string;
  line: number;
  message: string;
  severity: string;
}

export interface PreReviewToolsResult {
  findings: PreReviewFinding[];
}

/** Pre-review tools config (matches WorkspaceAutomationConfig.preReviewTools). */
export interface PreReviewToolsOptions {
  eslint?: boolean;
  semgrep?: boolean;
}

/**
 * Run pre-review tools (ESLint, Semgrep) in the snapshot and return serializable findings.
 */
export async function runPreReviewToolsActivity(
  snapshotPath: string,
  options: PreReviewToolsOptions
): Promise<PreReviewToolsResult> {
  const findings: PreReviewFinding[] = [];
  if (!options.eslint && !options.semgrep) {
    return { findings };
  }

  if (options.eslint) {
    try {
      const hasPackageJson = fs.existsSync(path.join(snapshotPath, 'package.json'));
      const eslintCmd = hasPackageJson
        ? 'npx eslint . --ext .ts,.tsx,.js,.jsx,.mjs,.cjs -f json --no-error-on-unmatched-pattern 2>/dev/null || true'
        : 'npx eslint@8 . --ext .ts,.tsx,.js,.jsx -f json --no-error-on-unmatched-pattern 2>/dev/null || true';
      const result = await execCommand(eslintCmd, { cwd: snapshotPath });
      const stdout = result.stdout?.trim() || '';
      if (stdout) {
        let parsed: Array<{ filePath: string; messages: Array<{ line: number; message: string; severity: number }> }>;
        try {
          parsed = JSON.parse(stdout) as Array<{ filePath: string; messages: Array<{ line: number; message: string; severity: number }> }>;
        } catch {
          return { findings };
        }
        if (!Array.isArray(parsed)) parsed = [];
        for (const file of parsed) {
          const relPath = path.relative(snapshotPath, file.filePath) || file.filePath;
          for (const m of file.messages || []) {
            findings.push({
              tool: 'eslint',
              path: relPath,
              line: m.line || 0,
              message: m.message || '',
              severity: m.severity === 2 ? 'error' : 'warning',
            });
          }
        }
      }
    } catch (e) {
      logger.warn('Pre-review ESLint failed (non-fatal)', { snapshotPath, error: e instanceof Error ? e.message : String(e) });
    }
  }

  if (options.semgrep) {
    try {
      const result = await execCommand('semgrep scan --json --no-git-ignore . 2>/dev/null || true', { cwd: snapshotPath });
      const stdout = result.stdout?.trim() || '';
      if (stdout) {
        const parsed = JSON.parse(stdout) as { results?: Array<{ path: string; start: { line: number }; extra: { message: string }; severity: string }> };
        const results = parsed?.results || [];
        for (const r of results) {
          findings.push({
            tool: 'semgrep',
            path: path.relative(snapshotPath, r.path) || r.path,
            line: r.start?.line ?? 0,
            message: r.extra?.message ?? '',
            severity: (r.severity || 'warning').toLowerCase(),
          });
        }
      }
    } catch (e) {
      logger.warn('Pre-review Semgrep failed (non-fatal)', { snapshotPath, error: e instanceof Error ? e.message : String(e) });
    }
  }

  logger.info(`Pre-review tools: ${findings.length} findings`, { snapshotPath, eslint: options.eslint, semgrep: options.semgrep });
  return { findings };
}

/**
 * Run enhanced PR review with agent (GitHub MCP).
 * Returns serializable review result and agent start time for verification.
 * Optional preReviewFindings are injected into the agent prompt.
 */
export async function runPRReviewWithAgentActivity(
  repo: string,
  prNumber: number,
  snapshotPath: string,
  preReviewFindings?: PreReviewFinding[]
): Promise<{ review: PRReviewResultSerializable; agentStartTime: number }> {
  logger.info(`🔨 [Activity] Running PR review with agent`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   PR #: ${prNumber}`);
  logger.info(`   Snapshot: ${snapshotPath}`);

  const agentStartTime = Date.now();
  const { enhancedPRReviewer } = await import('../../services/pr-reviewer-enhanced.js');
  const review = await enhancedPRReviewer.reviewPullRequestWithAgent(repo, prNumber, snapshotPath, preReviewFindings);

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
  return Object.fromEntries(Array.from(map.entries()).map(([k, v]) => [k, Array.from(v)]));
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
  return Object.fromEntries(Array.from(map.entries()));
}

/**
 * Fetch the latest CHANGES_REQUESTED review body and all inline review comments
 * for a pull request. Returns the review body (summary) and an array of inline
 * comments with path, line, and body.
 */
export async function getPRReviewFeedbackActivity(
  repo: string,
  prNumber: number
): Promise<{
  reviewBody: string;
  reviewComments: Array<{ path: string; line: number; body: string }>;
}> {
  logger.info(`🔨 [Activity] Fetching PR review feedback for PR #${prNumber}`);

  try {
    // 1. Find the latest actionable review (priority: CHANGES_REQUESTED > COMMENTED > any with body)
    const reviewsResult = await execCommand(
      `gh api repos/${repo}/pulls/${prNumber}/reviews --jq 'sort_by(.submitted_at) | reverse'`
    );
    const reviews = JSON.parse(reviewsResult.stdout || '[]') as Array<{
      id: number;
      state: string;
      body?: string;
      submitted_at?: string;
    }>;

    const targetReview =
      reviews.find((r) => r.state === 'CHANGES_REQUESTED') ||
      reviews.find((r) => r.state === 'COMMENTED' && r.body && r.body.length > 50) ||
      reviews.find((r) => r.body && r.body.length > 50);
    const reviewBody = targetReview?.body || '';
    const reviewId = targetReview?.id;
    const reviewState = targetReview?.state || 'none';

    logger.info(`✅ [Activity] Found review: ${targetReview ? `ID ${reviewId} (${reviewState})` : 'none'}`);

    // 2. Fetch all review comments on the PR
    //    (GitHub returns comments from all reviews; we filter by the review ID if available)
    const commentsResult = await execCommand(
      `gh api repos/${repo}/pulls/${prNumber}/comments --paginate --jq '.[] | {path, line: (.line // .original_line // 0), body, pull_request_review_id}'`
    );

    const rawLines = commentsResult.stdout.trim().split('\n').filter(Boolean);
    const allComments: Array<{ path: string; line: number; body: string; pull_request_review_id?: number }> = [];

    for (const line of rawLines) {
      try {
        const parsed = JSON.parse(line);
        if (parsed.path && parsed.body) {
          allComments.push({
            path: String(parsed.path),
            line: Number(parsed.line) || 0,
            body: String(parsed.body),
            pull_request_review_id: parsed.pull_request_review_id,
          });
        }
      } catch {
        // Skip malformed lines
      }
    }

    // Prefer comments from the specific CHANGES_REQUESTED review; fall back to all
    let reviewComments: Array<{ path: string; line: number; body: string }>;
    if (reviewId) {
      const filtered = allComments.filter((c) => c.pull_request_review_id === reviewId);
      reviewComments = filtered.length > 0 ? filtered : allComments;
    } else {
      reviewComments = allComments;
    }

    // Strip the pull_request_review_id from the result
    reviewComments = reviewComments.map(({ path, line, body }) => ({ path, line, body }));

    logger.info(`✅ [Activity] Fetched ${reviewComments.length} review comments`);

    return { reviewBody, reviewComments };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to fetch PR review feedback: ${msg}`);
    return { reviewBody: '', reviewComments: [] };
  }
}
