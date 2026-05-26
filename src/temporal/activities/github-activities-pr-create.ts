/**
 * GitHub Activities: PR creation and lookup
 */

import { logger } from '../../utils/logger.js';
import { githubService } from '../../services/github.js';

/**
 * Create draft pull request from agent workspace
 */
export async function createDraftPullRequestActivity(
  repo: string,
  issueNum: number,
  workspacePath: string,
  options?: {
    title?: string;
    body?: string;
    baseBranch?: string;
    commitMessage?: string;
    /** Rich context for structured PR body, commit messages, and labels */
    issueContext?: { number: number; title: string; body?: string; url?: string };
    agentContext?: { name: string; type: string; responseSummary?: string };
    testResult?: { ran: boolean; buildPassed?: boolean; testsPassed?: boolean; lintPassed?: boolean };
    todoStatus?: { total: number; completed: number; pending: number };
    triggerCommand?: string;
    labels?: string[];
  }
): Promise<{
  number: number;
  url: string;
  title: string;
} | null> {
  logger.info(`🔨 [Activity] Creating draft pull request`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   Issue #: ${issueNum}`);
  logger.info(`   Workspace: ${workspacePath}`);
  logger.info(`   PR Title: ${options?.title || 'N/A'}`);
  logger.info(`   Status: CREATING_PR`);

  try {
    const { githubService: gs } = await import('../../services/github.js');
    const prInfo = await gs.createDraftPullRequest(repo, issueNum, workspacePath, options || {});

    if (prInfo) {
      logger.info(`✅ [Activity] Draft pull request created successfully`);
      logger.info(`   PR #: ${prInfo.number}`);
      logger.info(`   PR URL: ${prInfo.url}`);
      logger.info(`   PR Title: ${prInfo.title}`);
      logger.info(`   Status: PR_CREATED`);
    } else {
      logger.info(`⚠️ [Activity] No PR created (no changes detected)`);
      logger.info(`   Repo: ${repo}`);
      logger.info(`   Issue #: ${issueNum}`);
      logger.info(`   Workspace: ${workspacePath}`);
      logger.info(`   Status: NO_CHANGES_DETECTED`);
    }

    return prInfo;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to create draft pull request`);
    logger.error(`   Repo: ${repo}`);
    logger.error(`   Issue #: ${issueNum}`);
    logger.error(`   Error: ${errorMessage}`);
    logger.error(`   Status: PR_CREATION_FAILED`);
    throw new Error(`Failed to create draft pull request: ${errorMessage}`);
  }
}

/**
 * Get existing open pull request for an issue (by search issue:N in PR list).
 * Returns PR info or null if none.
 */
export async function getExistingPRForIssueActivity(
  repo: string,
  issueNum: number
): Promise<{ number: number; url: string; title: string } | null> {
  try {
    return await githubService.getExistingPR(repo, issueNum);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn(`⚠️ [Activity] Could not check for existing PR: ${errorMessage}`);
    return null;
  }
}
