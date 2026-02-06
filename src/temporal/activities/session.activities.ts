/**
 * Session Activities
 * Temporal activities for get-or-create session and connect session to issue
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
 * Get or create session ID for repo + issue.
 * Returns existing session from SessionManager or a new UUID.
 */
export async function getOrCreateSessionIdActivity(
  repo: string,
  issueNum: number
): Promise<GetOrCreateSessionIdResult> {
  logger.info(`🔑 [Activity] Get or create session for ${repo}#${issueNum}`);
  try {
    const existing = await sessionManager.getSessionInfo(repo, issueNum);
    if (existing) {
      logger.info(`✅ [Activity] Using existing session: ${existing.sessionId}`);
      return {
        sessionId: existing.sessionId,
        isNew: false,
        snapshotWorkspacePath: existing.snapshotWorkspacePath,
      };
    }
    const sessionId = randomUUID();
    logger.info(`✅ [Activity] Created new session: ${sessionId}`);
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
 * Connect session to issue: persist sessionId (and optional snapshot path) for repo#issue.
 */
export async function connectSessionToIssueActivity(
  repo: string,
  issueNum: number,
  sessionId: string,
  snapshotWorkspacePath?: string
): Promise<void> {
  logger.info(`🔗 [Activity] Connecting session ${sessionId} to ${repo}#${issueNum}`);
  try {
    await sessionManager.saveSession(repo, issueNum, sessionId, snapshotWorkspacePath);
    logger.info(`✅ [Activity] Session connected to issue`);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error(`❌ [Activity] connectSessionToIssue failed: ${msg}`);
    throw new Error(`connectSessionToIssue failed: ${msg}`);
  }
}
