/**
 * GitHub Activities
 * Temporal activities for GitHub operations.
 * Sections: Project items → Comments → Sync → PR creation & lookup → Repo & project →
 * PR checkout/diff/files → PR fix lock → Branch prep → Commit & push.
 */

import { logger } from '../../utils/logger.js';
import { githubCLI, GitHubProjectItem } from '../../services/github-cli.service.js';
import { syncService } from '../../services/sync.service.js';
import { githubService } from '../../services/github.js';
import { projectService } from '../../services/project.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

// ─── Project items ──────────────────────────────────────────────────────────
/**
 * Fetch project items from GitHub
 */
export async function fetchProjectItems(
  projectId: string
): Promise<GitHubProjectItem[]> {
  try {
    return await githubCLI.listProjectItems(projectId);
  } catch (error: unknown) {
    throw new Error(`Failed to fetch project items: ${(error as Error).message}`);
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
  } catch (error: unknown) {
    throw new Error(`Failed to update project item: ${(error as Error).message}`);
  }
}

// ─── Comments ───────────────────────────────────────────────────────────────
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

// ─── Sync ────────────────────────────────────────────────────────────────────
/**
 * Sync from GitHub Projects
 */
export async function syncFromGitHubActivity(
  workspacePath: string
): Promise<unknown> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await syncService.syncFromGitHub(actualWorkspacePath);
  } catch (error: unknown) {
    throw new Error(`Failed to sync from GitHub: ${(error as Error).message}`);
  }
}

/**
 * Get sync state
 */
export async function getSyncStateActivity(
  workspacePath: string
): Promise<unknown> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await syncService.getSyncState(actualWorkspacePath);
  } catch (error: unknown) {
    throw new Error(`Failed to get sync state: ${(error as Error).message}`);
  }
}

// ─── PR creation & lookup ────────────────────────────────────────────────────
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
    testResult?: { ran: boolean; buildPassed?: boolean; testsPassed?: boolean };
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

// ─── Repo & project ──────────────────────────────────────────────────────────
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

// ─── PR checkout, diff, files ─────────────────────────────────────────────────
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
    const collectRightSideLinesFromPatch = (patch: string): Set<number> => {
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
    };
    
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
    const files = JSON.parse(result.stdout || '[]') as Array<Record<string, unknown>>;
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

// ── PR Fix Lock ─────────────────────────────────────────────────────────────
// Simple file-based lock to prevent concurrent /fix-pr on the same PR.

const PR_FIX_LOCKS_DIR = '/tmp/numrh-pr-fix-locks';

// ─── PR fix lock ─────────────────────────────────────────────────────────────
/**
 * Acquire a lock for a PR fix operation.
 * Returns { acquired: true } if lock was acquired, { acquired: false } if another fix is running.
 */
export async function acquirePRFixLockActivity(
  repo: string,
  prNumber: number
): Promise<{ acquired: boolean }> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  try {
    await fs.mkdir(PR_FIX_LOCKS_DIR, { recursive: true });

    const lockKey = `${repo.replace(/\//g, '_')}_pr${prNumber}`;
    const lockFile = join(PR_FIX_LOCKS_DIR, `${lockKey}.lock`);

    // Check if lock file exists and is recent (within 30 min — stale lock protection)
    try {
      const stat = await fs.stat(lockFile);
      const ageMs = Date.now() - stat.mtimeMs;
      const STALE_THRESHOLD_MS = 30 * 60 * 1000; // 30 minutes

      if (ageMs < STALE_THRESHOLD_MS) {
        logger.warn(`🔒 [Activity] PR fix lock already held for ${repo}#${prNumber} (age: ${Math.round(ageMs / 1000)}s)`);
        return { acquired: false };
      } else {
        logger.info(`🔒 [Activity] Stale lock found for ${repo}#${prNumber} (age: ${Math.round(ageMs / 1000)}s), overriding`);
        // Fall through to acquire
      }
    } catch {
      // Lock file doesn't exist — we can acquire
    }

    // Write lock file
    await fs.writeFile(lockFile, JSON.stringify({
      repo,
      prNumber,
      acquiredAt: new Date().toISOString(),
      pid: process.pid,
    }), 'utf-8');

    logger.info(`🔒 [Activity] PR fix lock acquired for ${repo}#${prNumber}`);
    return { acquired: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.warn(`⚠️ [Activity] Lock acquisition error (non-fatal): ${msg}`);
    // On error, allow proceeding (best-effort lock)
    return { acquired: true };
  }
}

/**
 * Release a PR fix lock.
 */
export async function releasePRFixLockActivity(
  repo: string,
  prNumber: number
): Promise<void> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  try {
    const lockKey = `${repo.replace(/\//g, '_')}_pr${prNumber}`;
    const lockFile = join(PR_FIX_LOCKS_DIR, `${lockKey}.lock`);
    await fs.unlink(lockFile);
    logger.info(`🔓 [Activity] PR fix lock released for ${repo}#${prNumber}`);
  } catch {
    // Lock file already gone — fine
  }
}

// ─── Branch prep (in-place) ──────────────────────────────────────────────────
/**
 * Prepare PR branch in-place (no worktree creation).
 *
 * Strategy:
 *   1. Get the PR branch name from GitHub.
 *   2. Fetch latest from origin (on the root repo).
 *   3. Look for an existing worktree that already has the PR branch checked out.
 *      - If found → use that worktree path, reset it to origin.
 *   4. If no worktree found → fall back to the root repo (checkout + reset).
 *   5. Always `git reset --hard origin/<branch>` + `git clean -fd` so the
 *      workspace is a clean copy of the remote branch.
 *
 * Used by /fix-pr to avoid worktree conflicts.
 */
export async function preparePRBranchInPlaceActivity(
  repo: string,
  prNumber: number,
  workspacePath: string
): Promise<{ workspacePath: string; branchName: string }> {
  logger.info(`🔨 [Activity] Preparing PR branch in-place`);
  logger.info(`   Repo: ${repo}`);
  logger.info(`   PR #: ${prNumber}`);
  logger.info(`   Workspace: ${workspacePath}`);

  try {
    const { execCommand, escapeShell } = await import('../../utils/shell.js');
    const { promises: fs } = await import('fs');
    const rootRepoPath = mapWorkspacePath(workspacePath);

    // 1. Get PR branch name
    const { stdout: prInfoJson } = await execCommand(
      `gh pr view ${prNumber} --repo ${repo} --json headRefName`
    );
    const prInfo = JSON.parse(prInfoJson);
    const branchName = prInfo.headRefName;
    logger.info(`📋 PR branch: ${branchName}`);

    // 2. Fetch latest from origin (on root repo so all worktrees see it)
    logger.info(`📥 Fetching latest from origin...`);
    await execCommand(
      `cd ${escapeShell(rootRepoPath)} && git fetch origin ${escapeShell(branchName)}`
    );

    // 3. Find an existing worktree that has the PR branch checked out
    let targetPath: string | null = null;

    try {
      const { stdout: worktreeListRaw } = await execCommand(
        `cd ${escapeShell(rootRepoPath)} && git worktree list --porcelain`
      );

      // Parse porcelain output to get worktree paths
      const worktreePaths: string[] = [];
      for (const line of worktreeListRaw.split('\n')) {
        if (line.startsWith('worktree ')) {
          worktreePaths.push(line.substring(9).trim());
        }
      }

      logger.info(`🔍 Scanning ${worktreePaths.length} worktrees for branch ${branchName}`);

      for (const wtPath of worktreePaths) {
        // Skip the root repo itself — we only want actual worktrees
        if (wtPath === rootRepoPath) continue;

        try {
          // Verify worktree is accessible
          await fs.access(wtPath);
          const files = await fs.readdir(wtPath);
          if (files.length === 0) continue;

          // Get the branch checked out in this worktree
          const { stdout: wtBranchRaw } = await execCommand(
            `git -C ${escapeShell(wtPath)} rev-parse --abbrev-ref HEAD`
          );
          const wtBranch = wtBranchRaw.trim();

          if (wtBranch === branchName) {
            logger.info(`✅ Found existing worktree with PR branch: ${wtPath}`);
            targetPath = wtPath;
            break;
          }
        } catch {
          // Worktree not accessible or broken — skip
          continue;
        }
      }
    } catch (listErr) {
      logger.warn(`⚠️ Could not list worktrees: ${listErr instanceof Error ? listErr.message : String(listErr)}`);
    }

    // 4. If no worktree found, fall back to root repo
    if (!targetPath) {
      logger.info(`ℹ️ No worktree found for branch ${branchName}, using root repo: ${rootRepoPath}`);
      targetPath = rootRepoPath;

      // Need to checkout the branch in root repo
      const { stdout: currentBranchRaw } = await execCommand(
        `cd ${escapeShell(targetPath)} && git rev-parse --abbrev-ref HEAD`
      );
      const currentBranch = currentBranchRaw.trim();

      if (currentBranch !== branchName) {
        logger.info(`🔀 Switching root repo from ${currentBranch} to ${branchName}`);

        // Check if branch exists locally
        let branchExistsLocally = false;
        try {
          await execCommand(
            `cd ${escapeShell(targetPath)} && git show-ref --verify --quiet refs/heads/${escapeShell(branchName)}`
          );
          branchExistsLocally = true;
        } catch {
          branchExistsLocally = false;
        }

        if (branchExistsLocally) {
          await execCommand(
            `cd ${escapeShell(targetPath)} && git checkout -f ${escapeShell(branchName)}`
          );
          logger.info(`✅ Checked out existing local branch: ${branchName}`);
        } else {
          await execCommand(
            `cd ${escapeShell(targetPath)} && git checkout -b ${escapeShell(branchName)} origin/${escapeShell(branchName)}`
          );
          logger.info(`✅ Created and checked out new branch: ${branchName}`);
        }
      } else {
        logger.info(`✅ Root repo already on branch ${branchName}`);
      }
    }

    // 5. Hard reset to origin (discard any local commits/changes)
    logger.info(`📥 Resetting ${branchName} to match origin in ${targetPath}...`);
    await execCommand(
      `cd ${escapeShell(targetPath)} && git reset --hard origin/${escapeShell(branchName)}`
    );

    // 6. Clean untracked files
    await execCommand(
      `cd ${escapeShell(targetPath)} && git clean -fd`
    );
    logger.info(`✅ Branch ${branchName} is clean and matches origin`);

    logger.info(`✅ [Activity] PR branch ${branchName} ready at ${targetPath}`);
    return { workspacePath: targetPath, branchName };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to prepare PR branch in-place`);
    logger.error(`   Error: ${errorMessage}`);
    throw new Error(`Failed to prepare PR branch in-place: ${errorMessage}`);
  }
}

// ─── Commit & push ──────────────────────────────────────────────────────────
/**
 * Commit and push changes with conflict handling
 * Pulls --rebase before push, retries on conflict.
 * Used by /fix-pr for in-place workspace.
 */
export async function commitAndPushFixChangesActivity(
  workspacePath: string,
  commitMessage: string,
  branchName: string
): Promise<{ committed: boolean; pushed: boolean; commitMessage?: string; branch?: string }> {
  const actualWorkspacePath = mapWorkspacePath(workspacePath);
  const { execCommand, escapeShell } = await import('../../utils/shell.js');
  const { githubService } = await import('../../services/github.js');

  try {
    logger.info('💾 [Activity] Committing and pushing fix changes (with conflict handling)', {
      workspacePath: actualWorkspacePath,
      branchName,
    });

    // Check if there are uncommitted changes
    const hasChanges = await githubService.hasUncommittedChanges(actualWorkspacePath);
    if (!hasChanges) {
      logger.info('ℹ️  [Activity] No uncommitted changes to commit');
      return { committed: false, pushed: false };
    }

    // Ensure git user config is set
    await (githubService as unknown as { ensureGitUserConfig(): Promise<void> }).ensureGitUserConfig();

    // Stage all changes
    logger.info('📋 [Activity] Staging all changes...');
    await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git add -A`);

    // Check if there are changes after staging
    const statusAfterStage = await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      logger.info('ℹ️  [Activity] No changes to commit after staging');
      return { committed: false, pushed: false };
    }

    // Commit
    logger.info(`💾 [Activity] Committing changes: ${commitMessage}`);
    await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git commit -m ${escapeShell(commitMessage)}`);

    // Pull --rebase before push to handle any remote changes
    logger.info(`📥 [Activity] Pulling --rebase before push on ${branchName}...`);
    try {
      await execCommand(
        `cd ${escapeShell(actualWorkspacePath)} && git pull --rebase origin ${escapeShell(branchName)}`
      );
    } catch (rebaseErr: unknown) {
      const msg = rebaseErr instanceof Error ? rebaseErr.message : String(rebaseErr);
      logger.warn(`⚠️ [Activity] Rebase failed, aborting rebase and trying merge: ${msg}`);
      try {
        await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git rebase --abort`);
      } catch {
        // No rebase in progress — fine
      }
      // Try simple pull merge
      try {
        await execCommand(
          `cd ${escapeShell(actualWorkspacePath)} && git pull origin ${escapeShell(branchName)}`
        );
      } catch {
        logger.warn(`⚠️ [Activity] Merge pull also failed, will try push anyway`);
      }
    }

    // Push with retry
    logger.info(`📤 [Activity] Pushing changes to branch: ${branchName}`);
    try {
      await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git push origin ${escapeShell(branchName)}`);
      logger.info('✅ [Activity] Successfully committed and pushed fix changes');
      return { committed: true, pushed: true, commitMessage, branch: branchName };
    } catch (pushErr: unknown) {
      const msg = pushErr instanceof Error ? pushErr.message : String(pushErr);
      logger.warn(`⚠️ [Activity] Push failed, retrying with pull --rebase: ${msg}`);

      // Retry: pull --rebase + push
      try {
        await execCommand(
          `cd ${escapeShell(actualWorkspacePath)} && git pull --rebase origin ${escapeShell(branchName)}`
        );
        await execCommand(`cd ${escapeShell(actualWorkspacePath)} && git push origin ${escapeShell(branchName)}`);
        logger.info('✅ [Activity] Successfully pushed on retry');
        return { committed: true, pushed: true, commitMessage, branch: branchName };
      } catch (retryErr: unknown) {
        const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        logger.warn(`⚠️ [Activity] Push retry also failed: ${retryMsg}`);
        return { committed: true, pushed: false, commitMessage, branch: branchName };
      }
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error('❌ [Activity] Failed to commit and push fix changes', {
      workspacePath: actualWorkspacePath,
      error: errorMessage,
    });
    throw new Error(`Failed to commit and push fix changes: ${errorMessage}`);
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
  // Use workspacePath directly — callers pass the correct absolute container path
  // (e.g. snapshot paths under /app/workspace-snapshots/). mapWorkspacePath would
  // incorrectly remap these to WORKSPACE_PATH, breaking git operations.
  const { execCommand, escapeShell } = await import('../../utils/shell.js');
  const { githubService } = await import('../../services/github.js');

  try {
    logger.info('💾 [Activity] Committing and pushing todo changes', {
      workspacePath,
      todoTitle,
      taskId,
      githubIssueNumber,
    });

    // Check if there are uncommitted changes
    const hasChanges = await githubService.hasUncommittedChanges(workspacePath);
    if (!hasChanges) {
      logger.info('ℹ️  [Activity] No uncommitted changes to commit');
      return { committed: false, pushed: false };
    }

    // Ensure git user config is set
    await (githubService as unknown as { ensureGitUserConfig(): Promise<void> }).ensureGitUserConfig();

    // Get current branch name
    let currentBranch: string;
    try {
      const branchResult = await execCommand(`cd ${escapeShell(workspacePath)} && git rev-parse --abbrev-ref HEAD`);
      currentBranch = branchResult.stdout.trim();
    } catch (error: unknown) {
      logger.warn(`⚠️  [Activity] Could not get current branch: ${(error as Error).message}`);
      return { committed: false, pushed: false };
    }

    // Stage all changes
    logger.info('📋 [Activity] Staging all changes...');
    await execCommand(`cd ${escapeShell(workspacePath)} && git add -A`);

    // Check if there are changes after staging
    const statusAfterStage = await execCommand(`cd ${escapeShell(workspacePath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      logger.info('ℹ️  [Activity] No changes to commit after staging');
      return { committed: false, pushed: false };
    }

    // Create commit message using smart builder
    const { buildSmartCommitMessage } = await import('../../utils/pr-commit-builder.js');
    const commitMessage = buildSmartCommitMessage({
      taskTitle: todoTitle,
      issue: githubIssueNumber ? { number: githubIssueNumber, title: todoTitle } : undefined,
    });

    logger.info(`💾 [Activity] Committing changes: ${commitMessage}`);
    await execCommand(`cd ${escapeShell(workspacePath)} && git commit -m ${escapeShell(commitMessage)}`);

    // Push to current branch
    logger.info(`📤 [Activity] Pushing changes to branch: ${currentBranch}`);
    try {
      await execCommand(`cd ${escapeShell(workspacePath)} && git push -u origin ${escapeShell(currentBranch)}`);
      logger.info('✅ [Activity] Successfully committed and pushed changes');
      return {
        committed: true,
        pushed: true,
        commitMessage,
        branch: currentBranch,
      };
    } catch (pushError: unknown) {
      logger.warn(`⚠️  [Activity] Commit succeeded but push failed: ${(pushError as Error).message}`);
      return {
        committed: true,
        pushed: false,
        commitMessage,
        branch: currentBranch,
      };
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error('❌ [Activity] Failed to commit and push todo changes', {
      workspacePath,
      todoTitle,
      error: errorMessage,
    });
    throw new Error(`Failed to commit and push todo changes: ${errorMessage}`);
  }
}
