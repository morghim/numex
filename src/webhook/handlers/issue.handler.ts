/**
 * Issue Handler
 * Handles new issue opened events (agent session creation).
 */

import { container } from '../../container.js';
import { logger } from '../../utils/logger.js';
import type { GitHubIssue } from '../webhook.types.js';

/**
 * Handle new issue opened event.
 * Creates a snapshot workspace and spawns an agent session.
 */
export async function handleIssueOpened(repo: string, issueNum: number, issue: GitHubIssue): Promise<void> {
  const config = container.config;
  const sessionManager = container.sessionManager;
  const defaultWorkspaceSnapshot = container.workspaceSnapshot;
  const githubService = container.github;
  const agentService = container.agentProcess;
  const projectService = container.projectService;

  const project = await projectService.getProjectByGithubRepo(repo);
  const workspaceSnapshot = project?.project.workspacePath
    ? new (await import('../../services/workspace-snapshot.js')).WorkspaceSnapshotService(undefined, project.project.workspacePath)
    : defaultWorkspaceSnapshot;

  logger.info(`Issue #${issueNum} opened. Initializing new Agent session...`, { repo, issueNum, title: issue.title });

  // Verify workspace exists
  const workspaceExists = await workspaceSnapshot.verifyWorkspacePath();
  if (!workspaceExists) {
    logger.warn(`Original workspace path may not exist: ${config.workspacePath}`);
  }

  const prompt = `Task: ${issue.title}\nContext: ${issue.body || ''}`;

  try {
    // Create snapshot workspace BEFORE spawning agent
    const tempSnapshotPath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);
    logger.info(`Temporary snapshot created: ${tempSnapshotPath}`);

    // Verify snapshot exists and has files
    const { promises: fs } = await import('fs');
    const snapshotExists = await fs.access(tempSnapshotPath).then(() => true).catch(() => false);
    if (!snapshotExists) {
      throw new Error(`CRITICAL: Snapshot was not created! Path does not exist: ${tempSnapshotPath}`);
    }
    const files = await fs.readdir(tempSnapshotPath);
    if (files.length === 0) {
      throw new Error(`CRITICAL: Snapshot is empty! No files copied to: ${tempSnapshotPath}`);
    }
    logger.debug(`Snapshot verified: ${files.length} items in snapshot`);

    // Safety checks
    if (tempSnapshotPath === config.workspacePath) {
      throw new Error('CRITICAL: Snapshot path equals original workspace path! This would modify the original repo!');
    }
    if (!tempSnapshotPath.includes('workspace-snapshots')) {
      logger.warn(`Snapshot path is not in snapshots directory: ${tempSnapshotPath}`);
    }

    // Spawn agent in the snapshot workspace
    const { sessionId, process: agentProcess } = await agentService.spawnAgent(prompt, tempSnapshotPath, {
      onSessionId: async (sid) => {
        try {
          const snapshotPath = await workspaceSnapshot.renameSnapshot(tempSnapshotPath, repo, issueNum, sid);
          logger.info(`Snapshot renamed with session ID: ${snapshotPath}`);

          await sessionManager.saveSession(repo, issueNum, sid, snapshotPath);
          logger.info(`Session ${sid} saved for ${repo}#${issueNum}`);

          // Verify
          const verifySid = await sessionManager.getSessionId(repo, issueNum);
          if (verifySid !== sid) {
            logger.error(`Session verification failed! Expected ${sid}, got ${verifySid}`);
          }

          const workspaceName = snapshotPath.split('/').pop() || 'workspace';
          const reply = `🤖 **Agent Started** in snapshot workspace \`${workspaceName}\`\nSession ID: \`${sid}\`\n\n✅ Workspace is running and ready (original repo is not modified). I have started working on this. You can reply here to give me more instructions!`;
          await githubService.postComment(repo, issueNum, reply);
        } catch (err) {
          logger.error('Error handling session', { error: err });
          await githubService.postErrorComment(repo, issueNum, err as Error);
        }
      },
      onError: async (error) => {
        await githubService.postErrorComment(repo, issueNum, error);
      },
    });

    if (!sessionId) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      if (agentProcess.killed || agentProcess.exitCode !== null) {
        await workspaceSnapshot.cleanup(tempSnapshotPath);
        throw new Error('No session_id found in agent output');
      }
    }
  } catch (e: unknown) {
    const err = e as Error & { stderr?: string };
    logger.error('Error starting agent', { error: err.message, stack: err.stack });
    const errorMsg = e instanceof Error ? (e as Error).message : String(e);
    const errorDetails = err.stderr ? `\n\nError details:\n\`\`\`\n${err.stderr.substring(0, 500)}\n\`\`\`` : '';
    await githubService.postComment(
      repo,
      issueNum,
      `❌ **Error starting agent:**\n\n${errorMsg}${errorDetails}\n\nPlease check the server logs for more details.`
    );
  }
}
