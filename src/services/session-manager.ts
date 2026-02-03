/**
 * Session management service
 * Handles loading, saving, and retrieving session information for repo#issue → Cursor session mapping.
 *
 * Storage: JSON file (config.sessionsFile). This is separate from SessionRepository (DB sessions table),
 * which stores task/agent execution context (projectId, taskId, agentId). Do not use SessionRepository
 * for issue→session lookup; use this SessionManager only for that.
 */

import { promises as fs } from 'fs';
import type { SessionMapping, SessionInfo } from '../types/index.js';
import { getIssueKey } from '../utils/paths.js';
import { config } from '../config/index.js';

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
      console.error('❌ Error loading sessions:', e);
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
      console.error('❌ Error saving sessions:', e);
      throw e;
    }
  }

  /**
   * Get session ID for an issue
   */
  async getSessionId(repo: string, issueNum: number): Promise<string | null> {
    try {
      const sessions = await this.loadSessions();
      const key = getIssueKey(repo, issueNum);
      return sessions[key]?.sessionId || null;
    } catch (e) {
      console.error('❌ Error getting session ID:', e);
      return null;
    }
  }

  /**
   * Get full session info for an issue
   */
  async getSessionInfo(repo: string, issueNum: number): Promise<SessionInfo | null> {
    try {
      const sessions = await this.loadSessions();
      const key = getIssueKey(repo, issueNum);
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
      console.error('❌ Error getting session info:', e);
      return null;
    }
  }

  /**
   * Save session ID for an issue
   */
  async saveSession(
    repo: string,
    issueNum: number,
    sessionId: string,
    snapshotWorkspacePath?: string
  ): Promise<void> {
    try {
      const sessions = await this.loadSessions();
      const key = getIssueKey(repo, issueNum);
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
      console.log(`✅ Saved session ${sessionId} for ${key}`);
    } catch (e) {
      console.error('❌ Error saving session ID:', e);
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
        console.log(`✅ Sessions file exists: ${this.sessionsFile}`);
      } catch {
        // File doesn't exist, create it with empty sessions
        await this.saveSessions({});
        console.log(`📝 Created new sessions file: ${this.sessionsFile}`);
      }
      console.log(`✅ Sessions file initialized: ${this.sessionsFile}`);
      console.log(`📊 Current sessions: ${Object.keys(sessions).length}`);
    } catch (e) {
      console.error('❌ Error initializing sessions file:', e);
    }
  }
}

// Export singleton instance
export const sessionManager = new SessionManager();
