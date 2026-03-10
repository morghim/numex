/**
 * Issue Comment Handler
 * Handles new comments on issues (agent chat, PR creation, etc.).
 */

import { container } from '../../container.js';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import { parseMentionCommand, COMMAND_RUN_MARKER } from '../utils/webhook.helpers.js';
import type { GitHubComment } from '../webhook.types.js';

/**
 * Handle new comment added event.
 */
export async function handleIssueComment(
  repo: string,
  issueNum: number,
  comment: GitHubComment,
  providedWorkspacePath?: string
): Promise<void> {
  const sessionManager = container.sessionManager;
  const defaultWorkspaceSnapshot = container.workspaceSnapshot;
  const githubService = container.github;
  const agentService = container.agentProcess;
  const projectService = 'projectService' in container ? container.projectService : undefined;

  logger.info(`Received comment event for ${repo}#${issueNum}`, {
    author: comment?.user?.login,
    type: comment?.user?.type,
  });

  if (!comment) {
    logger.debug('Skipping: No comment object');
    return;
  }

  const userLogin = comment.user?.login || '';
  const userType = comment.user?.type || '';

  const isBot = userType === 'Bot' ||
                userLogin.includes('[bot]') ||
                userLogin.endsWith('[bot]') ||
                userLogin === 'github-actions[bot]' ||
                userLogin === 'dependabot[bot]';

  // Skip comments from the app/bot user
  if (process.env.GITHUB_BOT_USERNAME && userLogin === process.env.GITHUB_BOT_USERNAME) {
    logger.debug(`Skipping comment from bot user: ${userLogin}`);
    return;
  }

  const commentBody = comment.body || '';
  // Hard stop: any comment with our command-run marker is a system comment
  if (commentBody.includes(COMMAND_RUN_MARKER)) {
    logger.debug('Skipping our own comment (command-run marker)');
    return;
  }

  const isOurComment = commentBody.includes('CURSOR_SID:') ||
                       (commentBody.includes('Session ID:') && commentBody.includes('Agent Started')) ||
                       (commentBody.includes('Agent Started') && commentBody.includes('snapshot workspace')) ||
                       (commentBody.includes('Agent Update:') && commentBody.includes('🤖')) ||
                       commentBody.startsWith('⏳ **Processing**') ||
                       commentBody.startsWith('ℹ️ **Already processed**') ||
                       (commentBody.includes('Pull Request Created!') && commentBody.includes('Draft PR')) ||
                       commentBody.includes('⚠️ **Cannot create PR') ||
                       commentBody.includes('✅ **Pull Request Created!') ||
                       commentBody.includes('🔗 **Pull Request Created') ||
                       commentBody.includes('❌ **Error') ||
                       commentBody.includes('ℹ️ **No changes to create PR') ||
                       (commentBody.includes('**Error') && commentBody.includes('processing comment')) ||
                       commentBody.includes('Planning Complete');

  if (isBot) {
    logger.debug(`Skipping bot comment from: ${userLogin}`);
    return;
  }

  if (isOurComment) {
    logger.debug('Skipping our own comment (contains agent markers)');
    return;
  }

  // Mention-commands are handled by handleMentionCommand; prevent falling through
  const mentionCmd = parseMentionCommand(comment.body);
  if (mentionCmd) {
    logger.debug(`Skipping agent chat; mention-command detected: ${mentionCmd.command}`);
    return;
  }

  logger.info(`Processing comment from: ${userLogin}`);

  const commentText = comment.body?.toLowerCase() || '';
  const explicitPRRequest = commentText.includes('create pr') ||
                           commentText.includes('create pull request') ||
                           commentText.includes('make pr') ||
                           commentText.includes('open pr');

  const hasExplicitMention = commentText.includes('@numrh-saas');
  const implementRequest = hasExplicitMention &&
                          (commentText.includes('implement') ||
                           commentText.includes('add feature') ||
                           commentText.includes('build feature'));

  const fixBugRequest = hasExplicitMention &&
                        (commentText.includes('fix bug') ||
                         commentText.includes('fix issue') ||
                         commentText.includes('debug'));

  try {
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);

    if (!sessionInfo) {
      logger.debug(`No session found for ${repo}#${issueNum}. Starting fresh.`);
    }

    let baseWorkspacePath = providedWorkspacePath || null;
    if (!baseWorkspacePath && projectService?.getProjectByGithubRepo) {
      const project = await projectService.getProjectByGithubRepo(repo);
      baseWorkspacePath = project?.project.workspacePath || null;
    }
    let workspaceSnapshot = defaultWorkspaceSnapshot;
    if (baseWorkspacePath) {
      const { WorkspaceSnapshotService } = await import('../../services/workspace-snapshot.js');
      workspaceSnapshot = new WorkspaceSnapshotService(undefined, baseWorkspacePath);
    }

    // Prefer an explicitly supplied workspace (used by tests/custom callers), otherwise reuse
    // the session snapshot, and finally create a temporary snapshot from the resolved base repo.
    let workspacePath = providedWorkspacePath || sessionInfo?.snapshotWorkspacePath || null;
    if (!workspacePath) {
      logger.debug('No snapshot found; creating a temporary snapshot...');
      workspacePath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);
    }

    // Handle explicit PR creation request
    if (explicitPRRequest) {
      logger.info('Explicit PR creation requested');
      try {
        const prInfo = await githubService.createDraftPullRequest(repo, issueNum, workspacePath, {
          title: `[Draft] Fix for issue #${issueNum}`,
        });
        if (prInfo) {
          await githubService.postComment(repo, issueNum,
            `✅ **Pull Request Created!**\n\nDraft PR #${prInfo.number} has been created: ${prInfo.url}\n\nThe PR is linked to this issue and ready for review.`
          );
        } else {
          await githubService.postComment(repo, issueNum,
            `ℹ️ **No changes to create PR**\n\nThere are no uncommitted changes in the workspace. Make some changes first, then request a PR.`
          );
        }
        return;
      } catch (prError: unknown) {
        logger.error('Error creating PR', { error: (prError as Error).message });
        await githubService.postErrorComment(repo, issueNum, prError as Error);
        return;
      }
    }

    // Handle feature implementation request
    if (implementRequest && sessionInfo?.snapshotWorkspacePath) {
      const implementationPrompt = `Implement the following feature:\n\n${comment.body}\n\nPlease implement this feature following best practices.`;
      const responseText = await agentService.spawnAgentAndCollectResponse(implementationPrompt, workspacePath, {
        resumeSessionId: sessionInfo?.sessionId,
        timeout: 10 * 60 * 1000,
      });
      await githubService.postComment(repo, issueNum,
        `🚀 **Feature Implementation Update:**\n\n${responseText.substring(0, 5000)}`
      );
      return;
    }

    // Handle bug fix request
    if (fixBugRequest && sessionInfo?.snapshotWorkspacePath) {
      const fixPrompt = `Fix the following bug/issue:\n\n${comment.body}\n\nPlease identify and fix the bug, then explain what was wrong and how you fixed it.`;
      const responseText = await agentService.spawnAgentAndCollectResponse(fixPrompt, workspacePath, {
        resumeSessionId: sessionInfo?.sessionId,
        timeout: 10 * 60 * 1000,
      });
      await githubService.postComment(repo, issueNum,
        `🐛 **Bug Fix Update:**\n\n${responseText.substring(0, 5000)}`
      );
      return;
    }

    // Default: spawn agent with comment body (Q&A / discussion phase)
    // Issue #90: optional discussion agent type — when set, resolve agent for Q&A (if different from planner)
    const agentOptions: { resumeSessionId?: string; timeout: number; mode?: 'plan' | 'ask' } = {
      resumeSessionId: sessionInfo?.sessionId,
      timeout: 5 * 60 * 1000,
      mode: 'ask',
    };
    if (config.discussionAgentType && workspacePath) {
      try {
        const discussionAgent = await container.agentService.getAgentByType(workspacePath, config.discussionAgentType);
        if (discussionAgent) {
          logger.info('Using discussion agent for Q&A', { agentType: config.discussionAgentType, agentId: discussionAgent.id });
        }
      } catch (e) {
        logger.debug('Discussion agent resolution failed (using default)', { error: (e as Error)?.message });
      }
    }
    const responseText = await agentService.spawnAgentAndCollectResponse(comment.body || '', workspacePath, agentOptions);

    if (!responseText || !responseText.trim()) {
      throw new Error('Agent returned empty response');
    }

    // If new session, try to save snapshot
    if (!sessionInfo) {
      const sessionMatch = responseText.match(/session[_\s-]?id[:\s]+([a-zA-Z0-9-]+)/i);
      if (sessionMatch && sessionMatch[1]) {
        const newSid = sessionMatch[1];
        const snapshotPath = await workspaceSnapshot.createSnapshot(repo, issueNum, newSid);
        await sessionManager.saveSession(repo, issueNum, newSid, snapshotPath);
        logger.info(`Saved new session ${newSid} for ${repo}#${issueNum}`);
      }
    }

    // Truncate and post response
    let briefResponse = responseText.trim();
    if (briefResponse.length > 50000) {
      briefResponse = briefResponse.substring(0, 50000) + `\n\n... (truncated, ${responseText.length - 50000} more characters)`;
    }

    await githubService.postComment(repo, issueNum, `🤖 **Agent Update:**\n\n${briefResponse}`);

    // Intelligent PR creation
    const shouldCreatePR = githubService.shouldCreatePR(responseText, comment.body);
    if (shouldCreatePR && sessionInfo?.snapshotWorkspacePath) {
      try {
        const prInfo = await githubService.createDraftPullRequest(repo, issueNum, sessionInfo.snapshotWorkspacePath, {
          title: `[Draft] Fix for issue #${issueNum}`,
        });
        if (prInfo) {
          logger.info(`Draft PR created: ${prInfo.url}`);
        }
      } catch (prError: unknown) {
        logger.error('Error creating PR (non-fatal)', { error: (prError as Error).message });
        await githubService.postComment(repo, issueNum,
          `⚠️ **Note:** Could not create pull request automatically. Error: ${(prError as Error).message}\n\nYou can create a PR manually from the snapshot workspace.`
        );
      }
    }
  } catch (err: unknown) {
    const e = err as Error & { stderr?: string; stdout?: string };
    logger.error('Error processing comment', { error: e.message, stack: e.stack });
    const errorMsg = err instanceof Error ? err.message : String(err);
    const errorDetails = e.stderr ? `\n\nError details:\n\`\`\`\n${e.stderr.substring(0, 500)}\n\`\`\`` : '';
    const stdoutPreview = e.stdout ? `\n\nOutput preview:\n\`\`\`\n${e.stdout.substring(0, 200)}\n\`\`\`` : '';
    await githubService.postComment(repo, issueNum,
      `❌ **Error processing comment:**\n\n${errorMsg}${errorDetails}${stdoutPreview}\n\nPlease check the server logs for more details.`
    );
  }
}
