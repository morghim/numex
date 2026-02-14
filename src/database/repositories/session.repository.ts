/**
 * Session Repository
 * Database operations for agent sessions (task/agent execution context: projectId, taskId, agentId, workspacePath).
 *
 * Storage: SQLite sessions table. This is separate from SessionManager (JSON file), which stores
 * repo#issue → Cursor session ID mapping for resume. Do not use this repository for issue→session
 * lookup; use SessionManager for that.
 */

import type * as BetterSqlite3 from 'better-sqlite3';
import { DatabaseManager } from '../db.js';

export interface Session {
  sessionId: string;
  projectId: string;
  taskId: string | null;
  agentId: string;
  workspacePath: string;
  status: 'active' | 'completed' | 'paused';
  context: Record<string, any> | null; // JSON
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateSessionInput {
  sessionId: string;
  projectId: string;
  taskId?: string | null;
  agentId: string;
  workspacePath: string;
  status?: 'active' | 'completed' | 'paused';
  context?: Record<string, any> | null;
}

export class SessionRepository {
  private db: BetterSqlite3.Database;

  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }

  /**
   * Create a new session
   */
  create(input: CreateSessionInput): Session {
    const stmt = this.db.prepare(`
      INSERT INTO sessions (
        session_id, project_id, task_id, agent_id, workspace_path, status, context
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      input.sessionId,
      input.projectId,
      input.taskId || null,
      input.agentId,
      input.workspacePath,
      input.status || 'active',
      input.context ? JSON.stringify(input.context) : null
    );

    return this.getById(input.sessionId)!;
  }

  /**
   * Get session by ID
   */
  getById(sessionId: string): Session | null {
    const stmt = this.db.prepare('SELECT * FROM sessions WHERE session_id = ?');
    const row = stmt.get(sessionId) as any;

    if (!row) return null;

    return this.mapRowToSession(row);
  }

  /**
   * Get sessions by project
   */
  getByProject(projectId: string, status?: string): Session[] {
    let query = 'SELECT * FROM sessions WHERE project_id = ?';
    const params: any[] = [projectId];

    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    query += ' ORDER BY created_at DESC';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as any[];

    return rows.map((row) => this.mapRowToSession(row));
  }

  /**
   * Get sessions by task
   */
  getByTask(taskId: string): Session[] {
    const stmt = this.db.prepare('SELECT * FROM sessions WHERE task_id = ? ORDER BY created_at DESC');
    const rows = stmt.all(taskId) as any[];

    return rows.map((row) => this.mapRowToSession(row));
  }

  /**
   * Get active session for task
   */
  getActiveByTask(taskId: string): Session | null {
    const stmt = this.db.prepare(
      'SELECT * FROM sessions WHERE task_id = ? AND status = ? ORDER BY created_at DESC LIMIT 1'
    );
    const row = stmt.get(taskId, 'active') as any;

    if (!row) return null;

    return this.mapRowToSession(row);
  }

  /**
   * Update session
   */
  update(sessionId: string, updates: Partial<CreateSessionInput>): Session | null {
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.taskId !== undefined) {
      fields.push('task_id = ?');
      values.push(updates.taskId);
    }
    if (updates.status !== undefined) {
      fields.push('status = ?');
      values.push(updates.status);
    }
    if (updates.context !== undefined) {
      fields.push('context = ?');
      values.push(updates.context ? JSON.stringify(updates.context) : null);
    }

    if (fields.length === 0) {
      return this.getById(sessionId);
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(sessionId);

    const stmt = this.db.prepare(
      `UPDATE sessions SET ${fields.join(', ')} WHERE session_id = ?`
    );
    stmt.run(...values);

    return this.getById(sessionId);
  }

  /**
   * Backward-compatible status-only updater.
   */
  updateStatus(sessionId: string, status: 'active' | 'completed' | 'paused'): boolean {
    const updated = this.update(sessionId, { status });
    return !!updated;
  }

  /**
   * Backward-compatible context-only updater.
   */
  updateContext(sessionId: string, context: Record<string, any> | null): boolean {
    const updated = this.update(sessionId, { context });
    return !!updated;
  }

  /**
   * Delete session
   */
  delete(sessionId: string): boolean {
    const stmt = this.db.prepare('DELETE FROM sessions WHERE session_id = ?');
    const result = stmt.run(sessionId);
    return result.changes > 0;
  }

  /**
   * Map database row to Session object
   */
  private mapRowToSession(row: any): Session {
    return {
      sessionId: row.session_id,
      projectId: row.project_id,
      taskId: row.task_id,
      agentId: row.agent_id,
      workspacePath: row.workspace_path,
      status: row.status as 'active' | 'completed' | 'paused',
      context: row.context ? JSON.parse(row.context) : null,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }
}
