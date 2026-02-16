/**
 * Pull Request Handler
 * Handles pull request events (opened, review, etc.).
 */

import { container } from '../../container.js';
import { logger } from '../../utils/logger.js';
import type { GitHubPullRequest, GitHubReview } from '../webhook.types.js';

/**
 * Handle pull request events.
 */
export async function handlePullRequest(
  repo: string,
  pr: GitHubPullRequest,
  action: string,
  providedWorkspacePath?: string
): Promise<void> {
  const config = container.config;
  const sessionManager = container.sessionManager;
  const githubService = container.github;
  const agentService = container.agentProcess;
  const prReviewer = container.prReviewer;

  logger.info(`PR #${pr.number} - Action: ${action}`, { repo, title: pr.title, state: pr.state });

  try {
    const prBody = pr.body || '';
    const issueMatch = prBody.match(/issue\s*#?(\d+)|fixes?\s*#?(\d+)|closes?\s*#?(\d+)/i);
    const issueNum = issueMatch ? parseInt(issueMatch[1] || issueMatch[2] || issueMatch[3], 10) : null;

    const _identifier = issueNum || pr.number;
    const sessionInfo = issueNum ? await sessionManager.getSessionInfo(repo, issueNum) : null;
    const workspacePath = providedWorkspacePath || sessionInfo?.snapshotWorkspacePath || config.workspacePath;

    // Handle feature implementation request
    if (action === 'opened' && pr.body?.toLowerCase().includes('implement')) {
      logger.info(`Feature implementation requested for PR #${pr.number}`);

      const implementationPrompt = await prReviewer.implementFeature(repo, pr.number, workspacePath);

      if (sessionInfo?.sessionId) {
        const responseText = await agentService.spawnAgentAndCollectResponse(
          implementationPrompt as string,
          workspacePath,
          { resumeSessionId: sessionInfo.sessionId, timeout: 10 * 60 * 1000 }
        );

        await githubService.postPRComment(repo, pr.number,
          `🤖 **Implementation Update:**\n\n${responseText.substring(0, 5000)}`
        );
      } else if (issueNum) {
        await githubService.postComment(repo, issueNum,
          `🚀 **Feature Implementation Started**\n\nWorking on implementing feature from PR #${pr.number}...`
        );
      }
    }

    // Handle bug fix request
    if (action === 'opened' && pr.body?.toLowerCase().includes('fix bug')) {
      logger.info(`Bug fix requested for PR #${pr.number}`);

      const review = await prReviewer.reviewPullRequest(repo, pr.number, workspacePath);

      if (review.bugsFound.length > 0) {
        await prReviewer.autoFixBugs(repo, pr.number, workspacePath, review.bugsFound);
        await githubService.postPRComment(repo, pr.number,
          `🔧 **Auto-fixed ${review.bugsFound.length} bugs**\n\nPlease review the changes and commit if acceptable.`
        );
      }
    }
  } catch (err: unknown) {
    const e = err as Error;
    logger.error('Error handling PR', { error: e.message, stack: e.stack });
    await githubService.postErrorComment(repo, pr.number, e);
  }
}

/**
 * Handle PR review comments.
 */
export async function handlePRReview(
  repo: string,
  pr: GitHubPullRequest,
  reviewData: Record<string, unknown>,
  _providedWorkspacePath?: string
): Promise<void> {
  logger.info(`PR Review comment on PR #${pr.number}`, { repo });

  try {
    const comment = (reviewData.comment || reviewData.review) as GitHubReview | undefined;
    if (!comment) return;

    const body = (comment.body ?? '').toLowerCase();

    if (body.includes('implement') || body.includes('add feature')) {
      logger.info('Feature implementation requested via review comment');
    }

    if (body.includes('fix') || body.includes('bug')) {
      logger.info('Bug fix requested via review comment');
    }
  } catch (err: unknown) {
    logger.error('Error handling PR review', { error: (err as Error).message });
  }
}
