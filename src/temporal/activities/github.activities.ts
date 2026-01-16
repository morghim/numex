/**
 * GitHub Activities
 * Temporal activities for GitHub operations
 */

import { githubCLI, GitHubProjectItem } from '../../services/github-cli.service';
import { syncService } from '../../services/sync.service';
import { githubService } from '../../services/github';
import { projectService } from '../../services/project.service';
import { mapWorkspacePath } from '../../utils/workspace-path';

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
 * Create issue comment (Temporal activity wrapper)
 */
export async function createIssueCommentActivity(
  repo: string,
  issueNumber: number,
  body: string
): Promise<void> {
  try {
    await githubService.postComment(repo, issueNumber, body);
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
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await syncService.syncFromGitHub(actualWorkspacePath);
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
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await syncService.getSyncState(actualWorkspacePath);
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
  console.log(`🔨 [Activity] Creating draft pull request`);
  console.log(`   Repo: ${repo}`);
  console.log(`   Issue #: ${issueNum}`);
  console.log(`   Workspace: ${workspacePath}`);
  console.log(`   PR Title: ${options?.title || 'N/A'}`);
  console.log(`   Status: CREATING_PR`);
  
  try {
    const { githubService } = await import('../../services/github');
    const prInfo = await githubService.createDraftPullRequest(repo, issueNum, workspacePath, options || {});
    
    if (prInfo) {
      console.log(`✅ [Activity] Draft pull request created successfully`);
      console.log(`   PR #: ${prInfo.number}`);
      console.log(`   PR URL: ${prInfo.url}`);
      console.log(`   PR Title: ${prInfo.title}`);
      console.log(`   Status: PR_CREATED`);
    } else {
      console.log(`⚠️ [Activity] No PR created (no changes detected)`);
      console.log(`   Repo: ${repo}`);
      console.log(`   Issue #: ${issueNum}`);
      console.log(`   Workspace: ${workspacePath}`);
      console.log(`   Status: NO_CHANGES_DETECTED`);
    }
    
    return prInfo;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ [Activity] Failed to create draft pull request`);
    console.error(`   Repo: ${repo}`);
    console.error(`   Issue #: ${issueNum}`);
    console.error(`   Error: ${errorMessage}`);
    console.error(`   Status: PR_CREATION_FAILED`);
    throw new Error(`Failed to create draft pull request: ${errorMessage}`);
  }
}

/**
 * Get GitHub repo for a workspace (used by workflows via activity)
 */
export async function getProjectRepoActivity(workspacePath: string): Promise<string | null> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const project = await projectService.getProjectByWorkspace(actualWorkspacePath);
    return project?.project.githubRepo || null;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to get project repo: ${errorMessage}`);
  }
}
