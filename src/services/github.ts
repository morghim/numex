/**
 * GitHub service
 * Handles GitHub API interactions including PR creation.
 * Implementation is split into github/*.ts modules; this file is the facade.
 */

import { execCommand, escapeShell } from '../utils/shell.js';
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

export { buildGitRemoteUrl, type PullRequestInfo, type PullRequestDetails } from './github/common.js';
export { generatePRBody, shouldCreatePR } from './github/pr-body.js';
export {
  createDiscussion,
  listDiscussionComments,
  postDiscussionComment,
  replyToDiscussionComment,
  getDiscussionNodeId,
  getRepositoryId,
  getDiscussionCategoryId,
  type DiscussionInfo,
  type DiscussionCommentInfo,
} from './github/discussions.js';

import type { PullRequestInfo, PullRequestDetails } from './github/common.js';
import * as gitHelpers from './github/git-helpers.js';
import * as prLookup from './github/pr-lookup.js';
import * as comments from './github/comments.js';
import * as reviewMethods from './github/review-methods.js';
import { generatePRBody as generatePRBodyFn, shouldCreatePR as shouldCreatePRFn } from './github/pr-body.js';
import { logger } from '../utils/logger.js';

export class GitHubService {
  async postComment(repo: string, issueNum: number, body: string): Promise<void> {
    return comments.postComment(repo, issueNum, body);
  }

  async listIssuesWithParentLink(repo: string, parentIssueNumber: number): Promise<Array<{ number: number; title: string }>> {
    return comments.listIssuesWithParentLink(repo, parentIssueNumber);
  }

  async createIssue(repo: string, title: string, body: string): Promise<number | undefined> {
    return comments.createIssue(repo, title, body);
  }

  async addIssueLabel(repo: string, issueNum: number, label: string): Promise<void> {
    return comments.addIssueLabel(repo, issueNum, label);
  }

  async postPRComment(repo: string, prNumber: number, body: string): Promise<void> {
    return comments.postPRComment(repo, prNumber, body);
  }

  async postErrorComment(repo: string, issueNum: number, error: Error | string): Promise<void> {
    return comments.postErrorComment(repo, issueNum, error);
  }

  async submitPRReview(
    repo: string,
    prNumber: number,
    body: string,
    event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT' = 'REQUEST_CHANGES',
    inlineComments?: Array<{ path: string; line: number; body: string; side?: 'RIGHT' | 'LEFT' }>
  ): Promise<{ url: string | null; id: number | null }> {
    return reviewMethods.submitPRReview(repo, prNumber, body, event, inlineComments);
  }

  async submitRequestChangesReview(
    repo: string,
    prNumber: number,
    body: string,
    inlineComments?: Array<{ path: string; line: number; body: string; side?: 'RIGHT' | 'LEFT' }>
  ): Promise<{ url: string | null; id: number | null }> {
    return reviewMethods.submitRequestChangesReview(repo, prNumber, body, inlineComments);
  }

  async getExistingPR(repo: string, issueNum: number): Promise<PullRequestInfo | null> {
    return prLookup.getExistingPR(repo, issueNum);
  }

  async getPullRequestDetails(repo: string, prNumber: number): Promise<PullRequestDetails | null> {
    return prLookup.getPullRequestDetails(repo, prNumber);
  }

  async getExistingPRDetailsByIssue(repo: string, issueNum: number): Promise<PullRequestDetails | null> {
    return prLookup.getExistingPRDetailsByIssue(repo, issueNum, (r, n) => prLookup.getPullRequestDetails(r, n));
  }

  async mergePullRequest(
    repo: string,
    prNumber: number,
    method: 'merge' | 'squash' | 'rebase' = 'merge'
  ): Promise<{ merged: boolean; message?: string }> {
    return prLookup.mergePullRequest(repo, prNumber, method);
  }

  async updatePullRequestFromWorkspace(
    repo: string,
    prNumber: number,
    workspacePath: string,
    commitMessage: string
  ): Promise<PullRequestInfo | null> {
    const pr = await prLookup.getPullRequestDetails(repo, prNumber);
    if (!pr) return null;

    const hasChanges = await gitHelpers.hasUncommittedChanges(workspacePath);
    if (!hasChanges) {
      logger.info(`ℹ️ No uncommitted changes found; nothing to push for PR #${prNumber}`);
      return { number: pr.number, url: pr.url, title: pr.title };
    }

    await gitHelpers.ensureOriginRemote(repo, workspacePath);
    await gitHelpers.checkoutRemoteBranch(workspacePath, pr.headRefName);
    await gitHelpers.ensureGitUserConfig();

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

    try {
      await comments.postPRComment(
        repo,
        prNumber,
        `♻️ **Draft PR updated**\n\nBranch: \`${pr.headRefName}\`\n\n<!-- numrh-saas:command-run -->`
      );
    } catch {
      // ignore
    }

    return { number: pr.number, url: pr.url, title: pr.title };
  }

  async hasUncommittedChanges(workspacePath: string): Promise<boolean> {
    return gitHelpers.hasUncommittedChanges(workspacePath);
  }

  async getChangedFiles(workspacePath: string): Promise<string[]> {
    return gitHelpers.getChangedFiles(workspacePath);
  }

  ensureGitUserConfig(): Promise<void> {
    return gitHelpers.ensureGitUserConfig();
  }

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
      issueContext?: IssueContext;
      agentContext?: AgentContext;
      testResult?: TestResult;
      todoStatus?: TodoStatus;
      triggerCommand?: string;
      labels?: string[];
    } = {}
  ): Promise<PullRequestInfo | null> {
    const existing = await prLookup.getExistingPRDetailsByIssue(repo, issueNum, (r, n) =>
      prLookup.getPullRequestDetails(r, n)
    );
    if (existing) {
      logger.info(`ℹ️ PR already exists for issue #${issueNum}: ${existing.url}`);

      const hasChanges = await gitHelpers.hasUncommittedChanges(workspacePath);
      if (!hasChanges) {
        logger.info(`ℹ️ No uncommitted changes found in workspace; nothing to push to existing PR`);
        return { number: existing.number, url: existing.url, title: existing.title };
      }

      await gitHelpers.ensureOriginRemote(repo, workspacePath);
      await gitHelpers.checkoutRemoteBranch(workspacePath, existing.headRefName);
      await gitHelpers.ensureGitUserConfig();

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

      try {
        await comments.postComment(
          repo,
          issueNum,
          `♻️ **Draft PR updated**\n\nPR: ${existing.url}\nBranch: \`${existing.headRefName}\`\n\n<!-- numrh-saas:command-run -->`
        );
      } catch {
        // ignore
      }

      return { number: existing.number, url: existing.url, title: existing.title };
    }

    const hasUncommitted = await gitHelpers.hasUncommittedChanges(workspacePath);
    const baseBranch = options.baseBranch || 'main';

    let currentBranch: string;
    try {
      const branchResult = await execCommand(`cd ${escapeShell(workspacePath)} && git rev-parse --abbrev-ref HEAD`);
      currentBranch = branchResult.stdout.trim();
    } catch {
      currentBranch = 'main';
    }

    let hasCommittedChangesAhead = false;
    if (!hasUncommitted && currentBranch !== 'main' && currentBranch !== 'master') {
      try {
        await execCommand(
          `cd ${escapeShell(workspacePath)} && git fetch origin ${escapeShell(baseBranch)} 2>/dev/null || true`
        );
        const aheadCmd = `cd ${escapeShell(workspacePath)} && git rev-list --count origin/${escapeShell(baseBranch)}..HEAD 2>/dev/null || echo 0`;
        const aheadResult = await execCommand(aheadCmd);
        const commitsAhead = parseInt(aheadResult.stdout.trim(), 10) || 0;
        hasCommittedChangesAhead = commitsAhead > 0;
        logger.info(`🔍 Branch ${currentBranch} is ${commitsAhead} commit(s) ahead of origin/${baseBranch}`);
      } catch (e: unknown) {
        logger.warn(`⚠️ Could not check commits ahead of base: ${(e as Error).message}`);
      }
    }

    if (!hasUncommitted && !hasCommittedChangesAhead) {
      logger.info(`ℹ️ No uncommitted changes and no commits ahead of ${baseBranch}, skipping PR creation`);
      return null;
    }

    let changedFiles: string[];
    try {
      const diffCmd = `cd ${escapeShell(workspacePath)} && git diff --name-only origin/${escapeShell(baseBranch)}..HEAD`;
      const diffResult = await execCommand(diffCmd);
      changedFiles = diffResult.stdout.trim().split('\n').filter((f) => f && f.trim().length > 0);
    } catch (e: unknown) {
      logger.warn(`⚠️ Could not get changed files from diff: ${(e as Error).message}`);
      changedFiles = await gitHelpers.getChangedFiles(workspacePath);
    }

    let branchName = options.headBranch || `issue-${issueNum}-${Date.now()}`;

    if (currentBranch === 'main' || currentBranch === 'master') {
      logger.info(`📝 Creating branch: ${branchName}`);
      await execCommand(`cd ${escapeShell(workspacePath)} && git checkout -B ${branchName}`);
    } else if (currentBranch.startsWith('issue-')) {
      logger.info(`ℹ️ Already on feature branch: ${currentBranch}, using it for PR`);
      branchName = currentBranch;
    } else {
      logger.info(`📝 Creating new branch: ${branchName} (was on ${currentBranch})`);
      await execCommand(`cd ${escapeShell(workspacePath)} && git checkout -B ${branchName}`);
    }

    await gitHelpers.ensureGitUserConfig();

    if (hasUncommitted) {
      logger.info(`📋 Staging all changes...`);
      await execCommand(`cd ${escapeShell(workspacePath)} && git add -A`);
      const statusAfterStage = await execCommand(`cd ${escapeShell(workspacePath)} && git status --porcelain`);
      if (!statusAfterStage.stdout.trim() && !hasCommittedChangesAhead) {
        logger.info(`ℹ️ No changes to commit after staging and no commits ahead`);
        return null;
      }

      if (statusAfterStage.stdout.trim()) {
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
      }
    }

    await gitHelpers.ensureOriginRemote(repo, workspacePath);

    logger.info(`📤 Pushing branch: ${branchName}`);
    try {
      await execCommand(`cd ${escapeShell(workspacePath)} && git push -u origin ${branchName}`);
    } catch (pushError: unknown) {
      logger.warn(`⚠️ Push failed: ${(pushError as Error).message}`);
      try {
        await execCommand(`cd ${escapeShell(workspacePath)} && git push --set-upstream origin ${branchName}`);
      } catch {
        logger.warn(`⚠️ Upstream push also failed. Branch may already be pushed.`);
      }
    }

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
        prBody = generatePRBodyFn(issueNum, changedFiles);
      }
    }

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
    logger.info(`🔨 Creating draft PR`);
    const result = await execCommand(cmd);

    const prUrl = result.stdout.trim();
    const prNumberMatch = prUrl.match(/pull\/(\d+)/);
    const prNumber = prNumberMatch ? parseInt(prNumberMatch[1], 10) : null;

    if (!prNumber) {
      throw new Error('Could not extract PR number from output');
    }

    const labels =
      options.labels ||
      determinePRLabels({
        triggerCommand: options.triggerCommand,
        taskTitle: options.issueContext?.title || options.title,
        changedFiles: changedFiles.length > 0 ? changedFiles : undefined,
      });
    if (labels.length > 0) {
      try {
        const labelArgs = labels.map((l) => `--add-label ${escapeShell(l)}`).join(' ');
        await execCommand(`gh pr edit ${prNumber} --repo ${repo} ${labelArgs}`);
        logger.info(`🏷️ Labels applied: ${labels.join(', ')}`);
      } catch (labelErr: unknown) {
        logger.warn(`⚠️ Could not apply labels (non-fatal): ${(labelErr as Error).message}`);
      }
    }

    const filesSummary =
      changedFiles.length > 0
        ? `\n\n**Changed Files (${changedFiles.length}):**\n${changedFiles
            .slice(0, 10)
            .map((f) => `- \`${f}\``)
            .join('\n')}${changedFiles.length > 10 ? `\n- _...and ${changedFiles.length - 10} more_` : ''}`
        : '';
    const linkComment = `🔗 **Pull Request Created**\n\nThis PR addresses issue #${issueNum}.\n\n**PR:** ${prUrl}${filesSummary}`;
    await comments.postComment(repo, issueNum, linkComment);

    logger.info(`✅ Created draft PR #${prNumber}: ${prUrl}`);

    return {
      number: prNumber,
      url: prUrl,
      title: prTitle,
    };
  }

  shouldCreatePR(responseText: string, userComment?: string): boolean {
    return shouldCreatePRFn(responseText, userComment);
  }
}

export const githubService = new GitHubService();
