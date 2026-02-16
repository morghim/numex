/**
 * GitHub service
 * Handles GitHub API interactions including PR creation
 */

import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { execCommand } from '../utils/shell.js';
import { escapeShell } from '../utils/shell.js';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  buildRichPRBody,
  buildPRTitle,
  buildSmartCommitMessage,
  determinePRLabels,
  type IssueContext,
  type AgentContext,
  type TestResult,
  type TodoStatus,
} from '../utils/pr-commit-builder.js';

/**
 * Build HTTPS remote URL for a GitHub repo, optionally with token for auth.
 * Use when setting git remote origin so push/pull work without prompting.
 */
export function buildGitRemoteUrl(repo: string, token?: string | null): string {
  if (token && token.trim()) {
    return `https://${token.trim()}@github.com/${repo}.git`;
  }
  return `https://github.com/${repo}.git`;
}

export interface PullRequestInfo {
  number: number;
  url: string;
  title: string;
}

export interface PullRequestDetails extends PullRequestInfo {
  headRefName: string;
  baseRefName?: string;
}

export class GitHubService {
  private async withTempFile(contents: string, prefix: string): Promise<{ filePath: string; cleanup: () => Promise<void> }> {
    const dir = os.tmpdir();
    const filePath = path.join(dir, `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}.txt`);
    await fs.writeFile(filePath, contents, 'utf-8');
    return {
      filePath,
      cleanup: async () => {
        try {
          await fs.rm(filePath, { force: true });
        } catch {
          // ignore
        }
      },
    };
  }

  /**
   * Post a comment to GitHub issue with error handling
   */
  async postComment(repo: string, issueNum: number, body: string): Promise<void> {
    try {
      // Use --body-file to avoid shell expansion on backticks/$/quotes.
      const tmp = await this.withTempFile(body, `gh-issue-${issueNum}`);
      try {
        const cmd = `gh issue comment ${issueNum} --repo ${repo} --body-file ${escapeShell(tmp.filePath)}`;
        await execCommand(cmd);
      } finally {
        await tmp.cleanup();
      }
      logger.info(`✅ Posted comment to Issue #${issueNum}`);
    } catch (e: any) {
      logger.error('❌ Error posting GitHub comment:', e);
      // Log the error but don't throw - we don't want to fail the whole process
      logger.error('Command output:', e.stdout || e.stderr || e.message);
    }
  }

  /**
   * List open issues in the repo that contain "Parent: #parentIssueNumber" in the body (Issue #90 idempotency).
   * Uses GitHub Search API. Returns issue number and title so we can skip creating duplicates by title + parent link.
   */
  async listIssuesWithParentLink(repo: string, parentIssueNumber: number): Promise<Array<{ number: number; title: string }>> {
    try {
      // GitHub search: repo:owner/repo "Parent: #90" is:issue is:open
      const q = `repo:${repo} "Parent: #${parentIssueNumber}" is:issue is:open`;
      const cmd = `gh api "search/issues?q=${encodeURIComponent(q)}&per_page=100" --jq '.items[] | {number: .number, title: .title}'`;
      const result = await execCommand(cmd);
      if (!result.stdout?.trim()) return [];
      const lines = result.stdout.trim().split('\n');
      const out: Array<{ number: number; title: string }> = [];
      for (const line of lines) {
        try {
          const obj = JSON.parse(line) as { number?: number; title?: string };
          if (typeof obj?.number === 'number' && typeof obj?.title === 'string') {
            out.push({ number: obj.number, title: obj.title });
          }
        } catch {
          // skip malformed line
        }
      }
      return out;
    } catch (e: any) {
      logger.warn('⚠️ Could not list issues with parent link (idempotency check skipped)', { repo, parentIssueNumber, error: e?.message ?? e });
      return [];
    }
  }

  /**
   * Create a GitHub issue (title + body). Returns issue number or undefined on failure.
   * Used by event-driven automation (e.g. action-failure → create issue).
   */
  async createIssue(repo: string, title: string, body: string): Promise<number | undefined> {
    try {
      const tmp = await this.withTempFile(body, 'gh-issue-create');
      try {
        const cmd = `gh issue create --repo ${escapeShell(repo)} --title ${escapeShell(title)} --body-file ${escapeShell(tmp.filePath)}`;
        const result = await execCommand(cmd);
        const match = result.stdout?.match(/issues\/(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          logger.info(`✅ Created issue #${num} in ${repo}`);
          return num;
        }
      } finally {
        await tmp.cleanup();
      }
    } catch (e: any) {
      logger.error('❌ Error creating GitHub issue:', e);
      logger.error('Command output:', e.stdout || e.stderr || e.message);
    }
    return undefined;
  }

  /**
   * Add a label to a GitHub issue (or PR, since issues and PRs share the same number space).
   * Issue #90: optional label when /proceed-to-plan is used.
   */
  async addIssueLabel(repo: string, issueNum: number, label: string): Promise<void> {
    try {
      const cmd = `gh issue edit ${issueNum} --repo ${escapeShell(repo)} --add-label ${escapeShell(label)}`;
      await execCommand(cmd);
      logger.info(`✅ Added label "${label}" to #${issueNum} in ${repo}`);
    } catch (e: any) {
      logger.warn(`⚠️ Could not add label to issue (non-fatal): ${e?.message ?? e}`);
    }
  }

  /**
   * Post a comment to GitHub PR
   */
  async postPRComment(repo: string, prNumber: number, body: string): Promise<void> {
    try {
      // Use --body-file to avoid shell expansion on backticks/$/quotes.
      const tmp = await this.withTempFile(body, `gh-pr-${prNumber}`);
      try {
        const cmd = `gh pr comment ${prNumber} --repo ${repo} --body-file ${escapeShell(tmp.filePath)}`;
        await execCommand(cmd);
      } finally {
        await tmp.cleanup();
      }
      logger.info(`✅ Posted comment to PR #${prNumber}`);
    } catch (e: any) {
      logger.error('❌ Error posting PR comment:', e);
      logger.error('Command output:', e.stdout || e.stderr || e.message);
    }
  }

  /**
   * Submit a PR review with a detailed body.
   * Returns the HTML URL of the created review when available.
   */
  async submitPRReview(
    repo: string,
    prNumber: number,
    body: string,
    event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT' = 'REQUEST_CHANGES',
    inlineComments?: Array<{ path: string; line: number; body: string; side?: 'RIGHT' | 'LEFT' }>
  ): Promise<{ url: string | null; id: number | null }> {
    try {
      // Use gh api with --input to avoid shell expansion on body content.
      const payload = JSON.stringify(
        {
          event,
          body,
          comments: (inlineComments || []).map((c) => ({
            path: c.path,
            line: c.line,
            side: c.side || 'RIGHT',
            body: c.body,
          })),
        },
        null,
        0
      );
      const tmp = await this.withTempFile(payload, `gh-review-${prNumber}`);
      let result;
      try {
        const cmd = `gh api -X POST repos/${repo}/pulls/${prNumber}/reviews --input ${escapeShell(tmp.filePath)}`;
        const reviewToken = process.env.GITHUB_REVIEW_TOKEN || process.env.GITHUB_TOKEN;
        result = await execCommand(cmd, {
          env: { ...process.env, GH_TOKEN: reviewToken },
        });
      } finally {
        await tmp.cleanup();
      }
      const parsed = JSON.parse(result.stdout || '{}');
      return {
        url: parsed.html_url || null,
        id: typeof parsed.id === 'number' ? parsed.id : null,
      };
    } catch (e: any) {
      logger.error('❌ Error submitting PR review:', e);
      logger.error('Command output:', e.stdout || e.stderr || e.message);
      const err = new Error(`Failed to submit PR review: ${e.message || e}`);
      (err as Error & { cause?: unknown }).cause = e;
      throw err;
    }
  }

  /**
   * Submit a PR review (REQUEST_CHANGES) with a detailed body.
   * Returns the HTML URL of the created review when available.
   * @deprecated Use submitPRReview instead
   */
  async submitRequestChangesReview(
    repo: string,
    prNumber: number,
    body: string,
    inlineComments?: Array<{ path: string; line: number; body: string; side?: 'RIGHT' | 'LEFT' }>
  ): Promise<{ url: string | null; id: number | null }> {
    return this.submitPRReview(repo, prNumber, body, 'REQUEST_CHANGES', inlineComments);
  }

  /**
   * Post an error comment to GitHub issue
   */
  async postErrorComment(repo: string, issueNum: number, error: Error | string): Promise<void> {
    const errorMsg = error instanceof Error ? error.message : String(error);
    const body = `❌ **Error:**\n\n${errorMsg}\n\nPlease check the server logs for more details.`;
    await this.postComment(repo, issueNum, body);
  }

  /**
   * Check if a PR already exists for this issue
   */
  async getExistingPR(repo: string, issueNum: number): Promise<PullRequestInfo | null> {
    try {
      // Search for PRs that mention this issue
      const cmd = `gh pr list --repo ${repo} --search "issue:${issueNum}" --json number,url,title --limit 1`;
      const result = await execCommand(cmd);
      const prs = JSON.parse(result.stdout);
      
      if (prs && prs.length > 0) {
        return {
          number: prs[0].number,
          url: prs[0].url,
          title: prs[0].title,
        };
      }
      return null;
    } catch (e: any) {
      logger.warn(`⚠️ Could not check for existing PR: ${e.message}`);
      return null;
    }
  }

  async getPullRequestDetails(repo: string, prNumber: number): Promise<PullRequestDetails | null> {
    try {
      const cmd = `gh pr view ${prNumber} --repo ${repo} --json number,url,title,headRefName,baseRefName`;
      const result = await execCommand(cmd);
      const pr = JSON.parse(result.stdout || '{}');
      if (!pr?.number || !pr?.url || !pr?.title || !pr?.headRefName) return null;
      return {
        number: Number(pr.number),
        url: String(pr.url),
        title: String(pr.title),
        headRefName: String(pr.headRefName),
        baseRefName: pr.baseRefName ? String(pr.baseRefName) : undefined,
      };
    } catch (e: any) {
      logger.warn(`⚠️ Could not get PR details: ${e.message}`);
      return null;
    }
  }

  async getExistingPRDetailsByIssue(repo: string, issueNum: number): Promise<PullRequestDetails | null> {
    try {
      // First find a PR via issue search, then fetch full details (including headRefName).
      const cmd = `gh pr list --repo ${repo} --search "issue:${issueNum}" --json number --limit 1`;
      const result = await execCommand(cmd);
      const prs = JSON.parse(result.stdout || '[]');
      const prNumber = Array.isArray(prs) && prs[0]?.number ? Number(prs[0].number) : null;
      if (!prNumber) return null;
      return await this.getPullRequestDetails(repo, prNumber);
    } catch (e: any) {
      logger.warn(`⚠️ Could not check for existing PR details: ${e.message}`);
      return null;
    }
  }

  private async ensureOriginRemote(repo: string, workspacePath: string): Promise<void> {
    try {
      const remoteResult = await execCommand(`cd ${escapeShell(workspacePath)} && git remote get-url origin`);
      const remoteUrl = remoteResult.stdout.trim();
      if (remoteUrl) logger.info(`🔗 Remote origin: ${remoteUrl.includes('@') ? 'https://***@github.com/...' : remoteUrl}`);
      return;
    } catch {
      const remoteUrl = buildGitRemoteUrl(repo, config.githubToken);
      const logUrl = config.githubToken ? `https://***@github.com/${repo}.git` : remoteUrl;
      logger.info(`⚠️ No remote configured, setting to: ${logUrl}`);
      await execCommand(
        `cd ${escapeShell(workspacePath)} && git remote add origin ${escapeShell(remoteUrl)} || git remote set-url origin ${escapeShell(remoteUrl)}`
      );
    }
  }

  private async checkoutRemoteBranch(workspacePath: string, branchName: string): Promise<void> {
    // Fetch the branch and make sure we are on it locally.
    await execCommand(`cd ${escapeShell(workspacePath)} && git fetch origin ${escapeShell(branchName)}`);

    // Stash any uncommitted changes before checkout to prevent
    // "Your local changes would be overwritten by checkout" errors.
    let stashed = false;
    try {
      const statusResult = await execCommand(`cd ${escapeShell(workspacePath)} && git status --porcelain`);
      if (statusResult.stdout.trim()) {
        logger.info(`📦 Stashing uncommitted changes before checkout to ${branchName}...`);
        await execCommand(
          `cd ${escapeShell(workspacePath)} && git stash push -u -m ${escapeShell(`auto-stash before checkout ${branchName}`)}`
        );
        stashed = true;
      }
    } catch (e: any) {
      logger.warn(`⚠️ Could not stash changes: ${e.message}`);
    }

    try {
      await execCommand(`cd ${escapeShell(workspacePath)} && git checkout ${escapeShell(branchName)}`);
    } catch {
      await execCommand(
        `cd ${escapeShell(workspacePath)} && git checkout -B ${escapeShell(branchName)} ${escapeShell(`origin/${branchName}`)}`
      );
    }

    // Re-apply stashed changes after checkout so they can be committed on the target branch.
    if (stashed) {
      try {
        logger.info(`📦 Restoring stashed changes on branch ${branchName}...`);
        await execCommand(`cd ${escapeShell(workspacePath)} && git stash pop`);
      } catch (e: any) {
        logger.warn(`⚠️ Could not pop stash (may have conflicts): ${e.message}`);
        // Changes remain in the stash; caller can still commit what's in the working tree.
      }
    }

    // Keep branch up to date to avoid non-fast-forward pushes.
    try {
      await execCommand(`cd ${escapeShell(workspacePath)} && git pull --rebase origin ${escapeShell(branchName)}`);
    } catch (e: any) {
      logger.warn(`⚠️ Could not rebase from origin/${branchName}: ${e.message}`);
      // Let the caller decide how to handle push failure; keep going.
    }
  }

  async updatePullRequestFromWorkspace(
    repo: string,
    prNumber: number,
    workspacePath: string,
    commitMessage: string
  ): Promise<PullRequestInfo | null> {
    const pr = await this.getPullRequestDetails(repo, prNumber);
    if (!pr) return null;

    const hasChanges = await this.hasUncommittedChanges(workspacePath);
    if (!hasChanges) {
      logger.info(`ℹ️ No uncommitted changes found; nothing to push for PR #${prNumber}`);
      return { number: pr.number, url: pr.url, title: pr.title };
    }

    await this.ensureOriginRemote(repo, workspacePath);
    await this.checkoutRemoteBranch(workspacePath, pr.headRefName);

    // Ensure git user config is set before committing
    await this.ensureGitUserConfig();

    logger.info(`📋 Staging all changes for PR #${prNumber}...`);
    await execCommand(`cd ${escapeShell(workspacePath)} && git add -A`);
    const statusAfterStage = await execCommand(`cd ${escapeShell(workspacePath)} && git status --porcelain`);
    if (!statusAfterStage.stdout.trim()) {
      logger.info(`ℹ️ No changes to commit after staging (PR update)`);
      return { number: pr.number, url: pr.url, title: pr.title };
    }

    logger.info(`💾 Committing PR update: ${commitMessage}`);
    await execCommand(`cd ${escapeShell(workspacePath)} && git commit -m ${escapeShell(commitMessage)}`);

    logger.info(`📤 Pushing PR updates to branch: ${pr.headRefName}`);
    await execCommand(`cd ${escapeShell(workspacePath)} && git push -u origin ${escapeShell(pr.headRefName)}`);

    // Best-effort: comment on PR
    try {
      await this.postPRComment(
        repo,
        prNumber,
        `♻️ **Draft PR updated**\n\nBranch: \`${pr.headRefName}\`\n\n<!-- numrh-saas:command-run -->`
      );
    } catch {
      // ignore
    }

    return { number: pr.number, url: pr.url, title: pr.title };
  }

  /**
   * Check if git user.email is configured globally
   */
  private async hasGitUserEmail(): Promise<boolean> {
    try {
      const result = await execCommand('git config --global --get user.email');
      return result.stdout.trim().length > 0;
    } catch {
      return false;
    }
  }

  /**
   * Check if git user.name is configured globally
   */
  private async hasGitUserName(): Promise<boolean> {
    try {
      const result = await execCommand('git config --global --get user.name');
      return result.stdout.trim().length > 0;
    } catch {
      return false;
    }
  }

  /**
   * Get git user.email if configured, otherwise return null
   */
  private async getGitUserEmail(): Promise<string | null> {
    try {
      const result = await execCommand('git config --global --get user.email');
      const email = result.stdout.trim();
      return email || null;
    } catch {
      return null;
    }
  }

  /**
   * Get git user.name if configured, otherwise return null
   */
  private async getGitUserName(): Promise<string | null> {
    try {
      const result = await execCommand('git config --global --get user.name');
      const name = result.stdout.trim();
      return name || null;
    } catch {
      return null;
    }
  }

  /**
   * Ensure git user.email and user.name are configured globally
   * Uses environment variables as fallback if not set
   */
  private async ensureGitUserConfig(): Promise<void> {
    const emailSet = await this.hasGitUserEmail();
    const nameSet = await this.hasGitUserName();

    // Get values from environment variables
    const envEmail = process.env.GIT_USER_EMAIL || process.env.GIT_EMAIL;
    const envName = process.env.GIT_USER_NAME || process.env.GIT_NAME;

    // Set email if not configured
    if (!emailSet) {
      if (envEmail) {
        logger.info(`📧 Setting git user.email from environment: ${envEmail}`);
        await execCommand(`git config --global user.email ${escapeShell(envEmail)}`);
      } else {
        const defaultEmail = 'agent@opencode.dev';
        logger.info(`⚠️ Git user.email not configured and no GIT_USER_EMAIL env var found. Setting default: ${defaultEmail}`);
        await execCommand(`git config --global user.email ${escapeShell(defaultEmail)}`);
      }
    } else {
      const currentEmail = await this.getGitUserEmail();
      logger.info(`✅ Git user.email already configured: ${currentEmail}`);
    }

    // Set name if not configured
    if (!nameSet) {
      if (envName) {
        logger.info(`👤 Setting git user.name from environment: ${envName}`);
        await execCommand(`git config --global user.name ${escapeShell(envName)}`);
      } else {
        const defaultName = 'OpenCode Agent';
        logger.info(`⚠️ Git user.name not configured and no GIT_USER_NAME env var found. Setting default: ${defaultName}`);
        await execCommand(`git config --global user.name ${escapeShell(defaultName)}`);
      }
    } else {
      const currentName = await this.getGitUserName();
      logger.info(`✅ Git user.name already configured: ${currentName}`);
    }
  }

  /**
   * Check if there are uncommitted changes in the workspace
   */
  async hasUncommittedChanges(workspacePath: string): Promise<boolean> {
    try {
      const cmd = `cd ${escapeShell(workspacePath)} && git status --porcelain`;
      const result = await execCommand(cmd);
      return result.stdout.trim().length > 0;
    } catch (e: any) {
      logger.warn(`⚠️ Could not check git status: ${e.message}`);
      return false;
    }
  }

  /**
   * Get list of changed files (both staged and unstaged)
   */
  async getChangedFiles(workspacePath: string): Promise<string[]> {
    try {
      // Get all changed files (staged + unstaged)
      // git status --porcelain format: XY filename
      // X = staged, Y = unstaged
      const cmd = `cd ${escapeShell(workspacePath)} && git status --porcelain`;
      const result = await execCommand(cmd);
      const lines = result.stdout.trim().split('\n').filter(line => line.length > 0);
      
      // Extract filenames (skip status codes, handle renames)
      const files: string[] = [];
      for (const line of lines) {
        if (line.length < 3) continue;
        
        // Handle rename: "R  old -> new"
        if (line.startsWith('R ')) {
          const match = line.match(/R\s+.*?->\s+(.+)$/);
          if (match && match[1]) {
            files.push(match[1].trim());
          }
        } else {
          // Regular change: "XY filename" or "XY "filename with spaces""
          const parts = line.substring(3).trim();
          if (parts.includes(' -> ')) {
            // Rename in one line
            const renamed = parts.split(' -> ')[1];
            files.push(renamed.trim());
          } else {
            files.push(parts);
          }
        }
      }
      
      // Filter out empty strings and duplicates
      const uniqueFiles = Array.from(new Set(files.filter(f => f && f.length > 0)));
      logger.info(`📋 Found ${uniqueFiles.length} changed files`);
      return uniqueFiles;
    } catch (e: any) {
      logger.warn(`⚠️ Could not get changed files: ${e.message}`);
      // Fallback: try git diff
      try {
        const diffCmd = `cd ${escapeShell(workspacePath)} && git diff --name-only HEAD`;
        const diffResult = await execCommand(diffCmd);
        const diffFiles = diffResult.stdout.trim().split('\n').filter(f => f && f.length > 0);
        logger.info(`📋 Found ${diffFiles.length} changed files (via git diff)`);
        return diffFiles;
      } catch (fallbackError: any) {
        logger.warn(`⚠️ Fallback also failed: ${fallbackError.message}`);
        return [];
      }
    }
  }

  /**
   * Create a draft pull request linked to an issue
   */
  async createDraftPullRequest(
    repo: string,
    issueNum: number,
    workspacePath: string,
    options: {
      title?: string;
      body?: string;
      baseBranch?: string;
      headBranch?: string;
      commitMessage?: string;
      /** Rich context for generating structured PR body and commit messages */
      issueContext?: IssueContext;
      agentContext?: AgentContext;
      testResult?: TestResult;
      todoStatus?: TodoStatus;
      triggerCommand?: string;
      labels?: string[];
    } = {}
  ): Promise<PullRequestInfo | null> {
    try {
      // If a PR already exists for this issue, update its head branch with new commits (if any).
      const existing = await this.getExistingPRDetailsByIssue(repo, issueNum);
      if (existing) {
        logger.info(`ℹ️ PR already exists for issue #${issueNum}: ${existing.url}`);

        const hasChanges = await this.hasUncommittedChanges(workspacePath);
        if (!hasChanges) {
          logger.info(`ℹ️ No uncommitted changes found in workspace; nothing to push to existing PR`);
          return { number: existing.number, url: existing.url, title: existing.title };
        }

        await this.ensureOriginRemote(repo, workspacePath);
        await this.checkoutRemoteBranch(workspacePath, existing.headRefName);

        // Ensure git user config is set before committing
        await this.ensureGitUserConfig();

        // Stage + commit + push to the existing PR branch
        logger.info(`📋 Staging all changes for existing PR...`);
        await execCommand(`cd ${escapeShell(workspacePath)} && git add -A`);
        const statusAfterStage = await execCommand(`cd ${escapeShell(workspacePath)} && git status --porcelain`);
        if (!statusAfterStage.stdout.trim()) {
          logger.info(`ℹ️ No changes to commit after staging (existing PR update)`);
          return { number: existing.number, url: existing.url, title: existing.title };
        }

        const commitMessage = options.commitMessage || `Update for issue #${issueNum}`;
        logger.info(`💾 Committing changes to existing PR branch: ${commitMessage}`);
        await execCommand(`cd ${escapeShell(workspacePath)} && git commit -m ${escapeShell(commitMessage)}`);

        logger.info(`📤 Pushing updates to existing PR branch: ${existing.headRefName}`);
        await execCommand(`cd ${escapeShell(workspacePath)} && git push -u origin ${escapeShell(existing.headRefName)}`);

        // Best-effort: comment on issue with update info
        try {
          await this.postComment(
            repo,
            issueNum,
            `♻️ **Draft PR updated**\n\nPR: ${existing.url}\nBranch: \`${existing.headRefName}\`\n\n<!-- numrh-saas:command-run -->`
          );
        } catch {
          // ignore
        }

        return { number: existing.number, url: existing.url, title: existing.title };
      }

      // Check if there are uncommitted changes OR already-committed changes ahead of base
      const hasUncommitted = await this.hasUncommittedChanges(workspacePath);
      const baseBranch = options.baseBranch || 'main';

      // Get current branch name (might already be on a feature branch)
      let currentBranch: string;
      try {
        const branchResult = await execCommand(`cd ${escapeShell(workspacePath)} && git rev-parse --abbrev-ref HEAD`);
        currentBranch = branchResult.stdout.trim();
      } catch {
        currentBranch = 'main'; // Default fallback
      }

      // Check if the current branch has commits ahead of the base branch
      // This handles the case where the agent already committed and pushed changes
      // before createDraftPullRequest is called (e.g. via commitAndPushTodoChangesActivity)
      let hasCommittedChangesAhead = false;
      if (!hasUncommitted && currentBranch !== 'main' && currentBranch !== 'master') {
        try {
          // Fetch latest base branch to ensure accurate comparison
          await execCommand(`cd ${escapeShell(workspacePath)} && git fetch origin ${escapeShell(baseBranch)} 2>/dev/null || true`);
          const aheadCmd = `cd ${escapeShell(workspacePath)} && git rev-list --count origin/${escapeShell(baseBranch)}..HEAD 2>/dev/null || echo 0`;
          const aheadResult = await execCommand(aheadCmd);
          const commitsAhead = parseInt(aheadResult.stdout.trim(), 10) || 0;
          hasCommittedChangesAhead = commitsAhead > 0;
          logger.info(`🔍 Branch ${currentBranch} is ${commitsAhead} commit(s) ahead of origin/${baseBranch}`, {
            hasUncommitted,
            hasCommittedChangesAhead,
            currentBranch,
            baseBranch,
          });
        } catch (e: any) {
          logger.warn(`⚠️ Could not check commits ahead of base: ${e.message}`);
        }
      }

      if (!hasUncommitted && !hasCommittedChangesAhead) {
        logger.info(`ℹ️ No uncommitted changes and no commits ahead of ${baseBranch}, skipping PR creation`);
        return null;
      }

      // Get changed files for PR description
      // Use git diff to compare with base branch (works for both uncommitted and committed changes)
      let changedFiles: string[] = [];
      try {
        const diffCmd = `cd ${escapeShell(workspacePath)} && git diff --name-only origin/${escapeShell(baseBranch)}..HEAD`;
        const diffResult = await execCommand(diffCmd);
        changedFiles = diffResult.stdout.trim().split('\n').filter(f => f && f.trim().length > 0);
        logger.info(`📋 Found ${changedFiles.length} changed files (via git diff origin/${baseBranch}..HEAD)`);
      } catch (e: any) {
        logger.warn(`⚠️ Could not get changed files from diff: ${e.message}`);
        // Fallback to uncommitted changes
        changedFiles = await this.getChangedFiles(workspacePath);
      }
      
      if (changedFiles.length > 0) {
        logger.info(`📋 Sample files: ${changedFiles.slice(0, 5).join(', ')}`);
      } else {
        logger.warn(`⚠️ No changed files detected for PR`);
      }

      // Create branch name from issue number
      let branchName = options.headBranch || `issue-${issueNum}-${Date.now()}`;
      
      // Only create new branch if we're not already on a feature branch
      if (currentBranch === 'main' || currentBranch === 'master') {
        logger.info(`📝 Creating branch: ${branchName}`);
        await execCommand(`cd ${escapeShell(workspacePath)} && git checkout -B ${branchName}`);
      } else if (currentBranch.startsWith('issue-')) {
        // Already on a feature branch, use it
        logger.info(`ℹ️ Already on feature branch: ${currentBranch}, using it for PR`);
        branchName = currentBranch;
      } else {
        // On some other branch, create new one
        logger.info(`📝 Creating new branch: ${branchName} (was on ${currentBranch})`);
        await execCommand(`cd ${escapeShell(workspacePath)} && git checkout -B ${branchName}`);
      }
      
      // Ensure git user config is set before committing
      await this.ensureGitUserConfig();

      // Only stage + commit if there are uncommitted changes
      // (skip if changes were already committed by a previous step like commitAndPushTodoChangesActivity)
      if (hasUncommitted) {
        // Stage all changes
        logger.info(`📋 Staging all changes...`);
        await execCommand(`cd ${escapeShell(workspacePath)} && git add -A`);
        
        // Verify there are still changes after staging (in case they were already staged)
        const statusAfterStage = await execCommand(`cd ${escapeShell(workspacePath)} && git status --porcelain`);
        if (!statusAfterStage.stdout.trim() && !hasCommittedChangesAhead) {
          logger.info(`ℹ️ No changes to commit after staging and no commits ahead`);
          return null;
        }

        if (statusAfterStage.stdout.trim()) {
          // Commit changes — use smart commit message when context is available
          let commitMessage = options.commitMessage;
          if (!commitMessage) {
            if (options.issueContext) {
              commitMessage = buildSmartCommitMessage({
                issue: options.issueContext,
                triggerCommand: options.triggerCommand,
                changedFiles: changedFiles.length > 0 ? changedFiles : undefined,
                agentSummary: options.agentContext?.responseSummary,
                taskTitle: options.issueContext.title,
              });
            } else {
              commitMessage = options.title || `Fix for issue #${issueNum}`;
            }
          }
          logger.info(`💾 Committing changes: ${commitMessage.split('\n')[0]}`);
          await execCommand(`cd ${escapeShell(workspacePath)} && git commit -m ${escapeShell(commitMessage)}`);
        } else {
          logger.info(`ℹ️ No uncommitted changes to commit, but branch has commits ahead — proceeding to create PR`);
        }
      } else {
        logger.info(`ℹ️ No uncommitted changes, but branch has ${hasCommittedChangesAhead ? 'commits ahead' : 'no commits ahead'} — proceeding to create PR from existing commits`);
      }
      
      await this.ensureOriginRemote(repo, workspacePath);
      
      // Push branch (ensure remote is up to date)
      logger.info(`📤 Pushing branch: ${branchName}`);
      try {
        await execCommand(`cd ${escapeShell(workspacePath)} && git push -u origin ${branchName}`);
      } catch (pushError: any) {
        // If push fails, try to set upstream
        logger.warn(`⚠️ Push failed, trying to set upstream: ${pushError.message}`);
        try {
          await execCommand(`cd ${escapeShell(workspacePath)} && git push --set-upstream origin ${branchName}`);
        } catch (upstreamError: any) {
          // If push still fails, it might be because everything is already pushed
          logger.warn(`⚠️ Upstream push also failed: ${upstreamError.message}. Branch may already be pushed.`);
        }
      }

      // Create PR body — use rich template when context is available
      let prBody = options.body;
      if (!prBody) {
        if (options.issueContext) {
          prBody = buildRichPRBody({
            repo,
            issue: options.issueContext,
            agent: options.agentContext,
            changedFiles: changedFiles.length > 0 ? changedFiles : undefined,
            testResult: options.testResult,
            todoStatus: options.todoStatus,
            triggerCommand: options.triggerCommand,
          });
        } else {
          prBody = this.generatePRBody(issueNum, changedFiles);
        }
      }
      
      // Create draft PR — use structured title when context is available
      let prTitle = options.title;
      if (!prTitle) {
        if (options.issueContext) {
          prTitle = buildPRTitle({
            issue: options.issueContext,
            agentType: options.agentContext?.type,
            triggerCommand: options.triggerCommand,
          });
        } else {
          prTitle = `[Draft] Fix for issue #${issueNum}`;
        }
      }
      
      const cmd = `gh pr create --repo ${repo} --draft --title ${escapeShell(prTitle)} --body ${escapeShell(prBody)} --base ${baseBranch} --head ${branchName}`;
      logger.info(`🔨 Creating draft PR: ${cmd}`);
      const result = await execCommand(cmd);
      
      // Extract PR number and URL from output
      const prUrl = result.stdout.trim();
      const prNumberMatch = prUrl.match(/pull\/(\d+)/);
      const prNumber = prNumberMatch ? parseInt(prNumberMatch[1], 10) : null;
      
      if (!prNumber) {
        throw new Error('Could not extract PR number from output');
      }

      // Apply labels if specified or auto-determined
      const labels = options.labels || determinePRLabels({
        triggerCommand: options.triggerCommand,
        taskTitle: options.issueContext?.title || options.title,
        changedFiles: changedFiles.length > 0 ? changedFiles : undefined,
      });
      if (labels.length > 0) {
        try {
          const labelArgs = labels.map((l) => `--add-label ${escapeShell(l)}`).join(' ');
          await execCommand(`gh pr edit ${prNumber} --repo ${repo} ${labelArgs}`);
          logger.info(`🏷️ Labels applied: ${labels.join(', ')}`);
        } catch (labelErr: any) {
          // Labels may not exist in the repo — non-fatal
          logger.warn(`⚠️ Could not apply labels (non-fatal): ${labelErr.message}`);
        }
      }

      // Link PR to issue by commenting
      const filesSummary = changedFiles.length > 0
        ? `\n\n**Changed Files (${changedFiles.length}):**\n${changedFiles.slice(0, 10).map(f => `- \`${f}\``).join('\n')}${changedFiles.length > 10 ? `\n- _...and ${changedFiles.length - 10} more_` : ''}`
        : '';
      const linkComment = `🔗 **Pull Request Created**\n\nThis PR addresses issue #${issueNum}.\n\n**PR:** ${prUrl}${filesSummary}`;
      await this.postComment(repo, issueNum, linkComment);

      logger.info(`✅ Created draft PR #${prNumber}: ${prUrl}`);
      
      return {
        number: prNumber,
        url: prUrl,
        title: prTitle,
      };
    } catch (e: any) {
      logger.error('❌ Error creating draft PR:', e);
      logger.error('Command output:', e.stdout || e.stderr || e.message);
      throw e;
    }
  }

  /**
   * Generate PR body with issue link and changed files
   */
  private generatePRBody(issueNum: number, changedFiles: string[]): string {
    // Filter out empty strings and ensure we have valid file paths
    const validFiles = changedFiles.filter(f => f && f.trim().length > 0);
    
    const filesList = validFiles.length > 0 
      ? `\n\n### Changed Files (${validFiles.length}):\n${validFiles.map(f => `- \`${f.trim()}\``).join('\n')}`
      : '\n\n### Changed Files:\n*No file changes detected.*';
    
    return `## Description\n\nThis pull request addresses issue #${issueNum}.\n\n**Note:** This is a draft PR created automatically. Please review and mark as ready when appropriate.${filesList}\n\n---\n\n*This PR was created automatically by the OpenCode GitHub Bridge.*`;
  }

  /**
   * Check if agent response indicates work completion
   */
  shouldCreatePR(responseText: string, userComment?: string): boolean {
    const text = (responseText + ' ' + (userComment || '')).toLowerCase();
    
    // Keywords that indicate completion or PR request
    const completionKeywords = [
      'create pull request',
      'create pr',
      'open pull request',
      'open pr',
      'draft pull request',
      'draft pr',
      'ready for review',
      'work is complete',
      'task is done',
      'finished',
      'completed',
      'done',
      'create a pr',
      'make a pr',
      'submit pr',
    ];
    
    return completionKeywords.some(keyword => text.includes(keyword));
  }
}

// Export singleton instance
export const githubService = new GitHubService();
