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
 * Get issue details for prompt (formatted)
 * Returns title, body, and URL in a consistent format
 */
export async function getIssueDetailsForPromptActivity(
  repo: string,
  issueNumber: number
): Promise<{ title: string; body: string; url?: string }> {
  console.log(`🔨 [Activity] Getting issue details for prompt`);
  console.log(`   Repo: ${repo}`);
  console.log(`   Issue #: ${issueNumber}`);
  
  try {
    const { execCommand } = await import('../../utils/shell');
    
    const result = await execCommand(`gh issue view ${issueNumber} --repo ${repo} --json title,body,url,number`);
    const parsed = JSON.parse(result.stdout || '{}');
    
    const details = {
      title: String(parsed.title || `Issue #${issueNumber}`),
      body: String(parsed.body || ''),
      url: parsed.url ? String(parsed.url) : undefined,
    };
    
    console.log(`✅ [Activity] Issue details retrieved: ${details.title}`);
    return details;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`⚠️  [Activity] Failed to get issue details, using defaults: ${errorMessage}`);
    return { title: `Issue #${issueNumber}`, body: '' };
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
    commitMessage?: string;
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

/**
 * Create PR checkout worktree
 * Creates a worktree and checks out the PR branch
 */
export async function createPRCheckoutWorktreeActivity(
  repo: string,
  prNumber: number
): Promise<string> {
  console.log(`🔨 [Activity] Creating PR checkout worktree`);
  console.log(`   Repo: ${repo}`);
  console.log(`   PR #: ${prNumber}`);
  
  try {
    const { workspaceSnapshot } = await import('../../services/workspace-snapshot');
    const { execCommand, escapeShell } = await import('../../utils/shell');
    
    const tempSnapshotPath = await workspaceSnapshot.createTempSnapshot(repo, prNumber);
    
    try {
      // Checkout PR branch into snapshot workspace (worktree can switch branches)
      // Note: Worktrees can switch branches, but if the PR branch is already checked out
      // in another worktree, gh pr checkout will fail. We handle this case below.
      await execCommand(`cd ${escapeShell(tempSnapshotPath)} && gh pr checkout ${prNumber} --repo ${repo}`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // If PR branch is already checked out in another worktree, fetch and checkout manually
      if (
        errorMessage.includes('already checked out') ||
        errorMessage.includes('branch.*is already checked out') ||
        errorMessage.includes('is already checked out')
      ) {
        console.warn(`⚠️  PR branch may be checked out elsewhere, attempting manual checkout...`);
        
        try {
          // Get PR branch information
          const { stdout: prInfoJson } = await execCommand(
            `gh pr view ${prNumber} --repo ${repo} --json headRefName,headRepository`
          );
          const prInfo = JSON.parse(prInfoJson);
          const branchName = prInfo.headRefName;
          const headRepo = prInfo.headRepository?.nameWithOwner || repo;
          
          console.log(`📋 Fetching PR branch: ${branchName} from ${headRepo}`);
          
          // Fetch the PR branch
          await execCommand(
            `cd ${escapeShell(tempSnapshotPath)} && git fetch origin ${escapeShell(branchName)}`
          );
          
          // Try to checkout the branch (worktree can switch branches)
          try {
            await execCommand(
              `cd ${escapeShell(tempSnapshotPath)} && git checkout ${escapeShell(branchName)}`
            );
          } catch {
            // If branch doesn't exist locally, create it from remote
            await execCommand(
              `cd ${escapeShell(tempSnapshotPath)} && git checkout -b ${escapeShell(branchName)} origin/${escapeShell(branchName)}`
            );
          }
          
          console.log(`✅ Successfully checked out PR branch: ${branchName}`);
        } catch (manualError: unknown) {
          const manualErrorMessage = manualError instanceof Error ? manualError.message : String(manualError);
          console.error(`❌ Failed to manually checkout PR branch: ${manualErrorMessage}`);
          // Re-throw original error if manual checkout also fails
          throw error;
        }
      } else {
        // Re-throw if it's a different error
        throw error;
      }
    }
    
    console.log(`✅ [Activity] PR checkout worktree created: ${tempSnapshotPath}`);
    return tempSnapshotPath;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ [Activity] Failed to create PR checkout worktree`);
    console.error(`   Repo: ${repo}`);
    console.error(`   PR #: ${prNumber}`);
    console.error(`   Error: ${errorMessage}`);
    throw new Error(`Failed to create PR checkout worktree: ${errorMessage}`);
  }
}

/**
 * Get PR diff line map
 * Fetches PR files and returns a map of filename -> set of line numbers
 */
export async function getPRDiffLineMapActivity(
  repo: string,
  prNumber: number
): Promise<Map<string, Set<number>>> {
  console.log(`🔨 [Activity] Getting PR diff line map`);
  console.log(`   Repo: ${repo}`);
  console.log(`   PR #: ${prNumber}`);
  
  try {
    const { execCommand } = await import('../../utils/shell');
    
    // Helper function to collect right-side lines from patch
    function collectRightSideLinesFromPatch(patch: string): Set<number> {
      const out = new Set<number>();
      let newLine = 0;
      for (const raw of (patch || '').split('\n')) {
        if (raw.startsWith('@@')) {
          const m = raw.match(/\+(\d+)(?:,\d+)?/);
          if (m?.[1]) newLine = parseInt(m[1], 10);
          continue;
        }
        if (raw.startsWith('+') && !raw.startsWith('+++')) {
          out.add(newLine);
          newLine++;
        } else if (!raw.startsWith('-') && !raw.startsWith('\\')) {
          newLine++;
        }
      }
      return out;
    }
    
    const result = await execCommand(`gh api repos/${repo}/pulls/${prNumber}/files --paginate`);
    const files = JSON.parse(result.stdout || '[]') as Array<{ filename: string; patch?: string | null }>;
    const map = new Map<string, Set<number>>();
    
    for (const f of files) {
      if (!f?.filename) continue;
      if (!f.patch) continue; // binary/huge files won't have patch
      const set = collectRightSideLinesFromPatch(f.patch);
      if (set.size > 0) map.set(f.filename, set);
    }
    
    console.log(`✅ [Activity] PR diff line map created: ${map.size} files`);
    return map;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ [Activity] Failed to get PR diff line map`);
    console.error(`   Repo: ${repo}`);
    console.error(`   PR #: ${prNumber}`);
    console.error(`   Error: ${errorMessage}`);
    throw new Error(`Failed to get PR diff line map: ${errorMessage}`);
  }
}

/**
 * Get PR files summary
 * Fetches PR files and returns summary statistics
 */
export async function getPRFilesSummaryActivity(
  repo: string,
  prNumber: number
): Promise<{
  totalFiles: number;
  totalAdditions: number;
  totalDeletions: number;
  files: Array<{ filename: string; additions: number; deletions: number; status: string }>;
}> {
  console.log(`🔨 [Activity] Getting PR files summary`);
  console.log(`   Repo: ${repo}`);
  console.log(`   PR #: ${prNumber}`);
  
  try {
    const { execCommand } = await import('../../utils/shell');
    
    const result = await execCommand(`gh api repos/${repo}/pulls/${prNumber}/files --paginate`);
    const files = JSON.parse(result.stdout || '[]') as Array<any>;
    const mapped = files
      .filter((f) => f && f.filename)
      .map((f) => ({
        filename: String(f.filename),
        additions: Number(f.additions || 0),
        deletions: Number(f.deletions || 0),
        status: String(f.status || ''),
      }));
    
    const summary = {
      totalFiles: mapped.length,
      totalAdditions: mapped.reduce((s, f) => s + f.additions, 0),
      totalDeletions: mapped.reduce((s, f) => s + f.deletions, 0),
      files: mapped,
    };
    
    console.log(`✅ [Activity] PR files summary: ${summary.totalFiles} files, +${summary.totalAdditions}/-${summary.totalDeletions}`);
    return summary;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ [Activity] Failed to get PR files summary`);
    console.error(`   Repo: ${repo}`);
    console.error(`   PR #: ${prNumber}`);
    console.error(`   Error: ${errorMessage}`);
    throw new Error(`Failed to get PR files summary: ${errorMessage}`);
  }
}

/**
 * Get PR details for prompt
 * Fetches PR title, body, and URL
 */
export async function getPRDetailsActivity(
  repo: string,
  prNumber: number
): Promise<{ title: string; body: string; url?: string }> {
  console.log(`🔨 [Activity] Getting PR details`);
  console.log(`   Repo: ${repo}`);
  console.log(`   PR #: ${prNumber}`);
  
  try {
    const { execCommand } = await import('../../utils/shell');
    
    const result = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json title,body,url,number`);
    const parsed = JSON.parse(result.stdout || '{}');
    
    const details = {
      title: String(parsed.title || `PR #${prNumber}`),
      body: String(parsed.body || ''),
      url: parsed.url ? String(parsed.url) : undefined,
    };
    
    console.log(`✅ [Activity] PR details retrieved: ${details.title}`);
    return details;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`⚠️  [Activity] Failed to get PR details, using defaults: ${errorMessage}`);
    return { title: `PR #${prNumber}`, body: '' };
  }
}
