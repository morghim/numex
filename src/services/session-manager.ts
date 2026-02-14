/**
 * Session management service
 * Handles loading, saving, and retrieving session information for repo#issue → Cursor session mapping.
 *
 * Sessions are now **workspace-scoped**: the key includes the agent workspace path so that
 * different agent types (planner, frontend, etc.) each get their own Cursor session.
 * This prevents cross-workspace context leakage that caused agents to escape their sandbox.
 *
 * Storage: JSON file (config.sessionsFile). This is separate from SessionRepository (DB sessions table),
 * which stores task/agent execution context (projectId, taskId, agentId). Do not use SessionRepository
 * for issue→session lookup; use this SessionManager only for that.
 */

import { promises as fs } from 'fs';
import type { SessionMapping, SessionInfo } from '../types/index.js';
import { getSessionKey } from '../utils/paths.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

export class SessionManager {
  private sessionsFile: string;

  constructor(sessionsFile?: string) {
    this.sessionsFile = sessionsFile || config.sessionsFile;
  }

  /**
   * Load session mappings from JSON file
   */
  async loadSessions(): Promise<SessionMapping> {
    try {
      const data = await fs.readFile(this.sessionsFile, 'utf-8');
      return JSON.parse(data);
    } catch (e: any) {
      if (e.code === 'ENOENT') {
        // File doesn't exist, return empty mapping
        return {};
      }
      logger.error('Error loading sessions', { error: e });
      return {};
    }
  }

  /**
   * Save session mappings to JSON file
   */
  async saveSessions(sessions: SessionMapping): Promise<void> {
    try {
      await fs.writeFile(this.sessionsFile, JSON.stringify(sessions, null, 2), 'utf-8');
    } catch (e) {
      logger.error('Error saving sessions', { error: e });
      throw e;
    }
  }

  /**
   * Get session ID for an issue, scoped to a specific workspace.
   * @param agentWorkspacePath - When provided, the lookup is scoped to this workspace.
   *   Different agent workspaces will have independent sessions.
   */
  async getSessionId(repo: string, issueNum: number, agentWorkspacePath?: string): Promise<string | null> {
    try {
      const sessions = await this.loadSessions();
      const key = getSessionKey(repo, issueNum, agentWorkspacePath);
      return sessions[key]?.sessionId || null;
    } catch (e) {
      logger.error('Error getting session ID', { error: e });
      return null;
    }
  }

  /**
   * Get full session info for an issue, scoped to a specific workspace.
   * @param agentWorkspacePath - When provided, the lookup is scoped to this workspace.
   */
  async getSessionInfo(repo: string, issueNum: number, agentWorkspacePath?: string): Promise<SessionInfo | null> {
    try {
      const sessions = await this.loadSessions();
      const key = getSessionKey(repo, issueNum, agentWorkspacePath);
      const session = sessions[key];
      if (!session) return null;
      
      return {
        sessionId: session.sessionId,
        repo: session.repo,
        issueNum: session.issueNum,
        snapshotWorkspacePath: session.snapshotWorkspacePath,
        createdAt: session.createdAt,
        lastUpdated: session.lastUpdated,
      };
    } catch (e) {
      logger.error('Error getting session info', { error: e });
      return null;
    }
  }

  /**
   * Save session ID for an issue, scoped to a specific workspace.
   * @param agentWorkspacePath - When provided, the session is stored under a workspace-scoped key.
   */
  async saveSession(
    repo: string,
    issueNum: number,
    sessionId: string,
    snapshotWorkspacePath?: string,
    agentWorkspacePath?: string
  ): Promise<void> {
    try {
      const sessions = await this.loadSessions();
      const key = getSessionKey(repo, issueNum, agentWorkspacePath);
      const now = new Date().toISOString();

      sessions[key] = {
        sessionId,
        repo,
        issueNum,
        snapshotWorkspacePath,
        createdAt: sessions[key]?.createdAt || now,
        lastUpdated: now,
      };

      await this.saveSessions(sessions);
      logger.info(`Saved session ${sessionId} for ${key}`);
    } catch (e) {
      logger.error('Error saving session ID', { error: e });
      throw e;
    }
  }

  /**
   * Initialize sessions file if it doesn't exist
   */
  async initialize(): Promise<void> {
    try {
      const sessions = await this.loadSessions();
      // Ensure the file exists by writing an empty sessions object if file doesn't exist
      try {
        await fs.access(this.sessionsFile);
        logger.debug(`Sessions file exists: ${this.sessionsFile}`);
      } catch {
        // File doesn't exist, create it with empty sessions
        await this.saveSessions({});
        logger.info(`Created new sessions file: ${this.sessionsFile}`);
      }
      logger.info(`Sessions file initialized: ${this.sessionsFile}`, { sessionCount: Object.keys(sessions).length });
    } catch (e) {
      logger.error('Error initializing sessions file', { error: e });
    }
  }
}

// Export singleton instance
export const sessionManager = new SessionManager();
