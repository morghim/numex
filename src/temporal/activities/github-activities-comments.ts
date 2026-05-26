/**
 * GitHub Activities: Comments and issue details
 */

import { logger } from '../../utils/logger.js';
import { githubCLI } from '../../services/github-cli.service.js';
import { githubService } from '../../services/github.js';

/**
 * Create issue comment
 */
export async function createIssueComment(
  repo: string,
  issueNumber: number,
  body: string
): Promise<void> {
  try {
    await githubCLI.createComment(repo, issueNumber, body);
  } catch (error: unknown) {
    throw new Error(`Failed to create comment: ${(error as Error).message}`);
  }
}

/**
 * Create issue comment (Temporal activity wrapper)
 */
export async function createIssueCommentActivity(
  repo: string,
  issueNumber: number,
  body: string
): Promise<void> {
  try {
    await githubService.postComment(repo, issueNumber, body);
  } catch (error: unknown) {
    throw new Error(`Failed to create comment: ${(error as Error).message}`);
  }
}

/**
 * Create a GitHub issue (Temporal activity). Returns issue number or null.
 */
export async function createIssueActivity(
  repo: string,
  title: string,
  body: string
): Promise<number | null> {
  try {
    const num = await githubService.createIssue(repo, title, body);
    return num ?? null;
  } catch (error: unknown) {
    logger.warn('createIssueActivity failed', { repo, error: (error as Error).message });
    return null;
  }
}

/**
 * Get issue details
 */
export async function getIssueDetails(
  repo: string,
  issueNumber: number
): Promise<unknown> {
  try {
    return await githubCLI.getIssue(repo, issueNumber);
  } catch (error: unknown) {
    throw new Error(`Failed to get issue: ${(error as Error).message}`);
  }
}

/**
 * Get issue details for prompt (formatted)
 * Returns title, body, and URL in a consistent format
 */
export async function getIssueDetailsForPromptActivity(
  repo: string,
  issueNumber: number
): Promise<{ title: string; body: string; url?: string }> {
  logger.info(`🔨 [Activity] Getting issue details for prompt`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   Issue #: ${issueNumber}`);

  try {
    const { execCommand } = await import('../../utils/shell.js');

    const result = await execCommand(`gh issue view ${issueNumber} --repo ${repo} --json title,body,url,number`);
    const parsed = JSON.parse(result.stdout || '{}');

    const details = {
      title: String(parsed.title || `Issue #${issueNumber}`),
      body: String(parsed.body || ''),
      url: parsed.url ? String(parsed.url) : undefined,
    };

    logger.info(`✅ [Activity] Issue details retrieved: ${details.title}`);
    return details;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn(`⚠️  [Activity] Failed to get issue details, using defaults: ${errorMessage}`);
    return { title: `Issue #${issueNumber}`, body: '' };
  }
}
