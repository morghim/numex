/**
 * GitHub Activities: PR checkout, diff, files
 */

import { logger } from '../../utils/logger.js';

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
            oldLineNum = parseInt(match[1], 10);
            newLineNum = parseInt(match[3], 10);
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

          const contextAfter: string[] = [];

          if (foundNew) {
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

          const isModification = i > 0 && lines[i - 1].startsWith('-') &&
                                 !lines[i - 1].startsWith('---');

          if (!isModification) {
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

          if (contextBuffer.length > 0) {
            for (let changeIdx = changes.length - 1; changeIdx >= 0; changeIdx--) {
              const change = changes[changeIdx];
              if (change.contextAfter.length < contextLines) {
                change.contextAfter.push(contextContent);
              } else {
                break;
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
