/**
 * GitHub Activities
 * Temporal activities for GitHub operations
 */

import { logger } from '../../utils/logger.js';
import { githubCLI, GitHubProjectItem } from '../../services/github-cli.service.js';
import { syncService } from '../../services/sync.service.js';
import { githubService } from '../../services/github.js';
import { projectService } from '../../services/project.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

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
  logger.info(`🔨 [Activity] Creating draft pull request`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   Issue #: ${issueNum}`);
  logger.info(`   Workspace: ${workspacePath}`);
  logger.info(`   PR Title: ${options?.title || 'N/A'}`);
  logger.info(`   Status: CREATING_PR`);
  
  try {
    const { githubService } = await import('../../services/github.js');
    const prInfo = await githubService.createDraftPullRequest(repo, issueNum, workspacePath, options || {});
    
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
 * Get project by workspace path (returns full project with projectId)
 */
export async function getProjectByWorkspaceActivity(workspacePath: string): Promise<{ id: string; name: string; githubRepo: string } | null> {
  logger.info(`🔍 [Activity] Getting project by workspace`);
  logger.info(`   Workspace: ${workspacePath}`);
  logger.info(`   Status: GETTING_PROJECT`);
  
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    logger.info(`   Mapped workspace: ${actualWorkspacePath}`);
    
    const project = await projectService.getProjectByWorkspace(actualWorkspacePath);
    
    if (project) {
      logger.info(`✅ [Activity] Project found`);
      logger.info(`   Project ID: ${project.project.id}`);
      logger.info(`   Project name: ${project.project.name}`);
      logger.info(`   GitHub repo: ${project.project.githubRepo}`);
      logger.info(`   Workspace path: ${project.project.workspacePath}`);
      logger.info(`   Status: PROJECT_FOUND`);
      return {
        id: project.project.id,
        name: project.project.name,
        githubRepo: project.project.githubRepo,
      };
    } else {
      logger.info(`❌ [Activity] Project not found`);
      logger.info(`   Workspace: ${actualWorkspacePath}`);
      logger.info(`   Status: PROJECT_NOT_FOUND`);
      return null;
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to get project`);
    logger.error(`   Workspace: ${workspacePath}`);
    logger.error(`   Error: ${errorMessage}`);
    logger.error(`   Status: GET_PROJECT_FAILED`);
    throw new Error(`Failed to get project by workspace: ${errorMessage}`);
  }
}

/**
 * Create PR checkout worktree (OPTIMIZED)
 * Uses optimized PR snapshot creation that tries to create worktree directly on PR branch
 * Falls back to base branch + checkout only if PR branch is already checked out elsewhere
 */
export async function createPRCheckoutWorktreeActivity(
  repo: string,
  prNumber: number,
  workspacePath?: string
): Promise<string> {
  logger.info(`🔨 [Activity] Creating optimized PR checkout worktree`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   PR #: ${prNumber}`);
  if (workspacePath) logger.info(`   Base workspace: ${workspacePath}`);
  
  try {
    const { workspaceSnapshot } = await import('../../services/workspace-snapshot.js');
    const { execCommand, escapeShell } = await import('../../utils/shell.js');
    
    // Get PR branch information first
    logger.info(`📋 Fetching PR branch information...`);
    const { stdout: prInfoJson } = await execCommand(
      `gh pr view ${prNumber} --repo ${repo} --json headRefName,headRepository`
    );
    const prInfo = JSON.parse(prInfoJson);
    const branchName = prInfo.headRefName;
    const headRepo = prInfo.headRepository?.nameWithOwner || repo;
    const prRemote = headRepo === repo ? 'origin' : headRepo.split('/')[0] || 'origin';
    
    logger.info(`📋 PR branch: ${branchName} from ${headRepo} (remote: ${prRemote})`);
    
    // Use optimized PR snapshot creation; pass workspace path from request when available
    const tempSnapshotPath = await workspaceSnapshot.createPRSnapshot(
      repo,
      prNumber,
      branchName,
      prRemote,
      workspacePath
    );
    
    logger.info(`✅ [Activity] Optimized PR checkout worktree created: ${tempSnapshotPath}`);
    return tempSnapshotPath;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to create PR checkout worktree`);
    logger.error(`   Repo: ${repo}`);
    logger.error(`   PR #: ${prNumber}`);
    logger.error(`   Error: ${errorMessage}`);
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
  logger.info(`🔨 [Activity] Getting PR diff line map`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   PR #: ${prNumber}`);
  
  try {
    const { execCommand } = await import('../../utils/shell.js');
    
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
    
    logger.info(`✅ [Activity] PR diff line map created: ${map.size} files`);
    return map;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to get PR diff line map`);
    logger.error(`   Repo: ${repo}`);
    logger.error(`   PR #: ${prNumber}`);
    logger.error(`   Error: ${errorMessage}`);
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
  logger.info(`🔨 [Activity] Getting PR files summary`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   PR #: ${prNumber}`);
  
  try {
    const { execCommand } = await import('../../utils/shell.js');
    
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
    
    logger.info(`✅ [Activity] PR files summary: ${summary.totalFiles} files, +${summary.totalAdditions}/-${summary.totalDeletions}`);
    return summary;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to get PR files summary`);
    logger.error(`   Repo: ${repo}`);
    logger.error(`   PR #: ${prNumber}`);
    logger.error(`   Error: ${errorMessage}`);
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
  logger.info(`🔨 [Activity] Getting PR details`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   PR #: ${prNumber}`);
  
  try {
    const { execCommand } = await import('../../utils/shell.js');
    
    const result = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json title,body,url,number`);
    const parsed = JSON.parse(result.stdout || '{}');
    
    const details = {
      title: String(parsed.title || `PR #${prNumber}`),
      body: String(parsed.body || ''),
      url: parsed.url ? String(parsed.url) : undefined,
    };
    
    logger.info(`✅ [Activity] PR details retrieved: ${details.title}`);
    return details;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn(`⚠️  [Activity] Failed to get PR details, using defaults: ${errorMessage}`);
    return { title: `PR #${prNumber}`, body: '' };
  }
}

/**
 * Get PR diff with before/after code snippets for each changed line
 * Returns map of filename -> array of line changes with context
 * Example: Before: `let c = 5` (invalid) -> After: `let c = 7` (valid)
 */
export async function getPRDiffWithContextActivity(
  repo: string,
  prNumber: number,
  contextLines: number = 3
): Promise<Map<string, Array<{
  line: number;
  oldLine?: string;
  newLine?: string;
  oldLineNumber?: number;
  newLineNumber: number;
  contextBefore: string[];
  contextAfter: string[];
  changeType: 'added' | 'deleted' | 'modified';
}>>> {
  logger.info(`🔨 [Activity] Getting PR diff with context`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   PR #: ${prNumber}`);
  logger.info(`   Context lines: ${contextLines}`);
  
  try {
    const { execCommand } = await import('../../utils/shell.js');
    
    const result = await execCommand(`gh api repos/${repo}/pulls/${prNumber}/files --paginate`);
    const files = JSON.parse(result.stdout || '[]') as Array<{
      filename: string;
      patch?: string | null;
      additions: number;
      deletions: number;
    }>;
    
    const diffMap = new Map<string, Array<{
      line: number;
      oldLine?: string;
      newLine?: string;
      oldLineNumber?: number;
      newLineNumber: number;
      contextBefore: string[];
      contextAfter: string[];
      changeType: 'added' | 'deleted' | 'modified';
    }>>();
    
    for (const file of files) {
      if (!file?.filename || !file.patch) continue;
      
      const changes: Array<{
        line: number;
        oldLine?: string;
        newLine?: string;
        oldLineNumber?: number;
        newLineNumber: number;
        contextBefore: string[];
        contextAfter: string[];
        changeType: 'added' | 'deleted' | 'modified';
      }> = [];
      
      const lines = file.patch.split('\n');
      let oldLineNum = 0;
      let newLineNum = 0;
      let inHunk = false;
      let hunkOldStart = 0;
      let hunkNewStart = 0;
      const contextBuffer: Array<{ type: 'old' | 'new' | 'both'; content: string }> = [];
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        // Skip header lines
        if (line.startsWith('diff ') || line.startsWith('index ') || 
            line.startsWith('---') || line.startsWith('+++')) {
          continue;
        }
        
        // Detect hunk header: @@ -oldStart,oldCount +newStart,newCount @@
        if (line.startsWith('@@')) {
          const match = line.match(/@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
          if (match) {
            hunkOldStart = parseInt(match[1], 10);
            hunkNewStart = parseInt(match[3], 10);
            oldLineNum = hunkOldStart;
            newLineNum = hunkNewStart;
            inHunk = true;
            contextBuffer.length = 0;
            continue;
          }
        }
        
        if (!inHunk) continue;
        
        // Track deletions (old code) - lines starting with '-'
        if (line.startsWith('-') && !line.startsWith('---')) {
          const oldContent = line.substring(1);
          
          // Look ahead to see if there's a corresponding addition
          let foundNew = false;
          let newContent = '';
          
          // Check next few lines for corresponding addition
          for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
            if (lines[j].startsWith('+') && !lines[j].startsWith('+++')) {
              newContent = lines[j].substring(1);
              foundNew = true;
              break;
            } else if (lines[j].startsWith('-') || lines[j].startsWith('@@')) {
              break;
            }
          }
          
          // Collect context before
          const contextBefore: string[] = [];
          for (let k = Math.max(0, contextBuffer.length - contextLines); k < contextBuffer.length; k++) {
            if (contextBuffer[k]?.type === 'both') {
              contextBefore.push(contextBuffer[k].content);
            }
          }
          
          // Collect context after (will be updated as we process more lines)
          const contextAfter: string[] = [];
          
          if (foundNew) {
            // Modified line
            changes.push({
              line: newLineNum,
              oldLine: oldContent,
              newLine: newContent,
              oldLineNumber: oldLineNum,
              newLineNumber: newLineNum,
              contextBefore,
              contextAfter,
              changeType: 'modified',
            });
            newLineNum++;
          } else {
            // Deleted line
            changes.push({
              line: oldLineNum,
              oldLine: oldContent,
              newLine: undefined,
              oldLineNumber: oldLineNum,
              newLineNumber: newLineNum,
              contextBefore,
              contextAfter,
              changeType: 'deleted',
            });
          }
          
          oldLineNum++;
          contextBuffer.push({ type: 'old', content: oldContent });
        }
        // Track additions (new code) - lines starting with '+'
        else if (line.startsWith('+') && !line.startsWith('+++')) {
          const newContent = line.substring(1);
          
          // Check if this is part of a modification (preceded by deletion)
          const isModification = i > 0 && lines[i - 1].startsWith('-') && 
                                 !lines[i - 1].startsWith('---');
          
          if (!isModification) {
            // New line addition
            const contextBefore: string[] = [];
            for (let k = Math.max(0, contextBuffer.length - contextLines); k < contextBuffer.length; k++) {
              if (contextBuffer[k]?.type === 'both') {
                contextBefore.push(contextBuffer[k].content);
              }
            }
            
            changes.push({
              line: newLineNum,
              oldLine: undefined,
              newLine: newContent,
              oldLineNumber: undefined,
              newLineNumber: newLineNum,
              contextBefore,
              contextAfter: [],
              changeType: 'added',
            });
          }
          
          newLineNum++;
          contextBuffer.push({ type: 'new', content: newContent });
        }
        // Track unchanged lines (context) - lines starting with ' '
        else if (line.startsWith(' ')) {
          const contextContent = line.substring(1);
          oldLineNum++;
          newLineNum++;
          contextBuffer.push({ type: 'both', content: contextContent });
          
          // Update contextAfter for previous changes
          if (contextBuffer.length > 0) {
            for (let changeIdx = changes.length - 1; changeIdx >= 0; changeIdx--) {
              const change = changes[changeIdx];
              if (change.contextAfter.length < contextLines) {
                change.contextAfter.push(contextContent);
              } else {
                break; // Stop updating once we have enough context
              }
            }
          }
        }
      }
      
      if (changes.length > 0) {
        diffMap.set(file.filename, changes);
      }
    }
    
    logger.info(`✅ [Activity] PR diff with context created: ${diffMap.size} files, ${Array.from(diffMap.values()).reduce((sum, arr) => sum + arr.length, 0)} changes`);
    return diffMap;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to get PR diff with context`);
    logger.error(`   Repo: ${repo}`);
    logger.error(`   PR #: ${prNumber}`);
    logger.error(`   Error: ${errorMessage}`);
    throw new Error(`Failed to get PR diff with context: ${errorMessage}`);
  }
}

/**
 * Commit and push changes for a completed todo
 */
export async function commitAndPushTodoChangesActivity(
  workspacePath: string,
  todoTitle: string,
  taskId?: string,
  githubIssueNumber?: number
): Promise<{ committed: boolean; pushed: boolean; commitMessage?: string; branch?: string }> {
  const actualWorkspacePath = mapWorkspacePath(workspacePath);
  const { execCommand, escapeShell } = await import('../../utils/shell.js');
  const { githubService } = await import('../../services/github.js');

  try {
    logger.info('💾 [Activity] Committing and pushing todo changes', {
      workspacePath: actualWorkspacePath,
      todoTitle,
      taskId,
      githubIssueNumber,
    });

    // Check if there are uncommitted changes
    const hasChanges = await githubService.hasUncommittedChanges(actualWorkspacePath);
    if (!hasChanges) {
      logger.info('ℹ️  [Activity] No uncommitted changes to commit');
      return { committed: false, pushed: false };
    }

    // Ensure git user config is set
    await (githubService as any).ensureGitUserConfig();

    // Get current branch name
    let currentBranch: string;
    try {
      const branchResult = await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git rev-parse --abbrev-ref HEAD`);
      currentBranch = branchResult.stdout.trim();
    } catch (error: any) {
      logger.warn(`⚠️  [Activity] Could not get current branch: ${error.message}`);
      return { committed: false, pushed: false };
    }

    // Stage all changes
    logger.info('📋 [Activity] Staging all changes...');
    await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git add -A`);

    // Check if there are changes after staging
    const statusAfterStage = await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      logger.info('ℹ️  [Activity] No changes to commit after staging');
      return { committed: false, pushed: false };
    }

    // Create commit message
    const issueRef = githubIssueNumber ? ` (issue #${githubIssueNumber})` : '';
    const taskRef = taskId ? ` [task: ${taskId}]` : '';
    const commitMessage = `feat: ${todoTitle}${issueRef}${taskRef}`;

    logger.info(`💾 [Activity] Committing changes: ${commitMessage}`);
    await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git commit -m ${escapeShell(commitMessage)}`);

    // Push to current branch
    logger.info(`📤 [Activity] Pushing changes to branch: ${currentBranch}`);
    try {
      await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git push -u origin ${escapeShell(currentBranch)}`);
      logger.info('✅ [Activity] Successfully committed and pushed changes');
      return {
        committed: true,
        pushed: true,
        commitMessage,
        branch: currentBranch,
      };
    } catch (pushError: any) {
      logger.warn(`⚠️  [Activity] Commit succeeded but push failed: ${pushError.message}`);
      return {
        committed: true,
        pushed: false,
        commitMessage,
        branch: currentBranch,
      };
    }
  } catch (error: any) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error('❌ [Activity] Failed to commit and push todo changes', {
      workspacePath: actualWorkspacePath,
      todoTitle,
      error: errorMessage,
    });
    throw new Error(`Failed to commit and push todo changes: ${errorMessage}`);
  }
}
