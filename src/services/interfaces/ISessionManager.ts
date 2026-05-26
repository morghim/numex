/**
 * Session Manager Interface
 * Contract for managing agent sessions (mapping issues to sessions).
 */

import type { SessionInfo, SessionMapping } from '../../types/index.js';

export interface ISessionManager {
  /** Initialize session storage */
  initialize(): Promise<void>;

  /** Save a session mapping */
  saveSession(repo: string, issueNum: number, sessionId: string, snapshotPath?: string): Promise<void>;

  /** Get session ID for a repo/issue */
  getSessionId(repo: string, issueNum: number): Promise<string | null>;

  /** Get full session info */
  getSessionInfo(repo: string, issueNum: number): Promise<SessionInfo | null>;

  /** Load all sessions */
  loadSessions(): Promise<SessionMapping>;
}
