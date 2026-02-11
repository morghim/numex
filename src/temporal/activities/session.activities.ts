/**
 * Session Activities
 * Temporal activities for get-or-create session and connect session to issue.
 *
 * Sessions are now **workspace-scoped**: each agent workspace gets its own Cursor session
 * so that conversation history from one agent type doesn't leak into another.
 */

import { logger } from '../../utils/logger.js';
import { randomUUID } from 'crypto';
import { sessionManager } from '../../services/session-manager.js';

export interface GetOrCreateSessionIdResult {
  sessionId: string;
  isNew: boolean;
  snapshotWorkspacePath?: string;
}

/**
 * Get or create session ID for repo + issue, scoped to a specific agent workspace.
 *
 * @param repo - GitHub repo (owner/name)
 * @param issueNum - Issue or PR number
 * @param agentWorkspacePath - The agent's workspace path. When provided, the session is
 *   scoped to this workspace so different agents don't share Cursor sessions.
 */
export async function getOrCreateSessionIdActivity(
  repo: string,
  issueNum: number,
  agentWorkspacePath?: string
): Promise<GetOrCreateSessionIdResult> {
  const scope = agentWorkspacePath ? `${repo}#${issueNum} (workspace: ${agentWorkspacePath})` : `${repo}#${issueNum}`;
  logger.info(`🔑 [Activity] Get or create session for ${scope}`);
  try {
    const existing = await sessionManager.getSessionInfo(repo, issueNum, agentWorkspacePath);
    if (existing) {
      logger.info(`✅ [Activity] Using existing session: ${existing.sessionId} (scoped to workspace)`);
      return {
        sessionId: existing.sessionId,
        isNew: false,
        snapshotWorkspacePath: existing.snapshotWorkspacePath,
      };
    }
    const sessionId = randomUUID();
    logger.info(`✅ [Activity] Created new session: ${sessionId} (scoped to workspace)`);
    return {
      sessionId,
      isNew: true,
    };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error(`❌ [Activity] getOrCreateSessionId failed: ${msg}`);
    throw new Error(`getOrCreateSessionId failed: ${msg}`);
  }
}

/**
 * Connect session to issue: persist sessionId (and optional snapshot path) for repo#issue,
 * scoped to the agent workspace.
 *
 * @param agentWorkspacePath - The agent's workspace path used as scope key.
 */
export async function connectSessionToIssueActivity(
  repo: string,
  issueNum: number,
  sessionId: string,
  snapshotWorkspacePath?: string,
  agentWorkspacePath?: string
): Promise<void> {
  const scope = agentWorkspacePath ? `${repo}#${issueNum} (workspace: ${agentWorkspacePath})` : `${repo}#${issueNum}`;
  logger.info(`🔗 [Activity] Connecting session ${sessionId} to ${scope}`);
  try {
    await sessionManager.saveSession(repo, issueNum, sessionId, snapshotWorkspacePath, agentWorkspacePath);
    logger.info(`✅ [Activity] Session connected to issue (workspace-scoped)`);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error(`❌ [Activity] connectSessionToIssue failed: ${msg}`);
    throw new Error(`connectSessionToIssue failed: ${msg}`);
  }
}
