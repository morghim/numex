/**
 * GitHub Activities
 * Temporal activities for GitHub operations
 */

import { githubCLI, GitHubProjectItem } from '../../services/github-cli.service';
import { syncService } from '../../services/sync.service';

/**
 * Fetch project items from GitHub
 */
export async function fetchProjectItems(
  projectId: string
): Promise<GitHubProjectItem[]> {
  try {
    return await githubCLI.listProjectItems(projectId);
  } catch (error: any) {
    throw new Error(`Failed to fetch project items: ${error.message}`);
  }
}

/**
 * Update project item field
 */
export async function updateProjectItemField(
  projectId: string,
  itemId: string,
  fieldId: string,
  optionId: string
): Promise<void> {
  try {
    await githubCLI.updateItemField(projectId, itemId, fieldId, optionId);
  } catch (error: any) {
    throw new Error(`Failed to update project item: ${error.message}`);
  }
}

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
  } catch (error: any) {
    throw new Error(`Failed to create comment: ${error.message}`);
  }
}

/**
 * Get issue details
 */
export async function getIssueDetails(
  repo: string,
  issueNumber: number
): Promise<any> {
  try {
    return await githubCLI.getIssue(repo, issueNumber);
  } catch (error: any) {
    throw new Error(`Failed to get issue: ${error.message}`);
  }
}

/**
 * Sync from GitHub Projects
 */
export async function syncFromGitHubActivity(
  workspacePath: string
): Promise<any> {
  try {
    return await syncService.syncFromGitHub(workspacePath);
  } catch (error: any) {
    throw new Error(`Failed to sync from GitHub: ${error.message}`);
  }
}

/**
 * Get sync state
 */
export async function getSyncStateActivity(
  workspacePath: string
): Promise<any> {
  try {
    return await syncService.getSyncState(workspacePath);
  } catch (error: any) {
    throw new Error(`Failed to get sync state: ${error.message}`);
  }
}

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
  }
): Promise<{
  number: number;
  url: string;
  title: string;
} | null> {
  try {
    const { githubService } = await import('../../services/github');
    return await githubService.createDraftPullRequest(repo, issueNum, workspacePath, options || {});
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to create draft pull request: ${errorMessage}`);
  }
}
