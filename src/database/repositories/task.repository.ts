/**
 * Task Repository
 * Database operations for tasks
 */

import type * as BetterSqlite3 from 'better-sqlite3';
import { DatabaseManager } from '../db.js';

interface DatabaseRow {
  id: string;
  project_id: string;
  github_item_id: string | null;
  github_issue_number: number | null;
  title: string;
  description: string | null;
  state: string;
  priority: string | null;
  assigned_agent: string | null;
  workspace_path: string | null;
  session_id: string | null;
  files_to_modify: string;
  files_to_read: string;
  files_to_ignore: string;
  dependencies: string;
  blockers: string;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  projectId: string;
  githubItemId: string | null;
  githubIssueNumber: number | null;
  title: string;
  description: string | null;
  state: string;
  priority: string | null;
  assignedAgent: string | null;
  workspacePath: string | null;
  sessionId: string | null;
  filesToModify: string[]; // JSON array
  filesToRead: string[]; // JSON array
  filesToIgnore: string[]; // JSON array
  dependencies: string[]; // JSON array
  blockers: string[]; // JSON array
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateTaskInput {
  id?: string;
  projectId: string;
  githubItemId?: string | null;
  githubIssueNumber?: number | null;
  title: string;
  description?: string | null;
  state: string;
  priority?: string | null;
  assignedAgent?: string | null;
  workspacePath?: string | null;
  sessionId?: string | null;
  filesToModify?: string[];
  filesToRead?: string[];
  filesToIgnore?: string[];
  dependencies?: string[];
  blockers?: string[];
}

export class TaskRepository {
  private db: BetterSqlite3.Database;

  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }

  /**
   * Create a new task
   */
  create(input: CreateTaskInput): Task {
    // Input validation
    if (!input.projectId || typeof input.projectId !== 'string') {
      throw new Error('Project ID is required');
    }
    if (!input.title || typeof input.title !== 'string' || input.title.trim().length === 0) {
      throw new Error('Task title is required');
    }
    if (!input.state || typeof input.state !== 'string') {
      throw new Error('Task state is required');
    }
    
    const id = input.id || `task-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

    const stmt = this.db.prepare(`
      INSERT INTO tasks (
        id, project_id, github_item_id, github_issue_number, title, description,
        state, priority, assigned_agent, workspace_path, session_id,
        files_to_modify, files_to_read, files_to_ignore, dependencies, blockers
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Normalize priority to uppercase
    const normalizedPriority = input.priority ? input.priority.toUpperCase() : null;
    
    stmt.run(
      id,
      input.projectId,
      input.githubItemId || null,
      input.githubIssueNumber || null,
      input.title,
      input.description || null,
      input.state,
      normalizedPriority,
      input.assignedAgent || null,
      input.workspacePath || null,
      input.sessionId || null,
      JSON.stringify(input.filesToModify || []),
      JSON.stringify(input.filesToRead || []),
      JSON.stringify(input.filesToIgnore || []),
      JSON.stringify(input.dependencies || []),
      JSON.stringify(input.blockers || [])
    );

    return this.getById(id)!;
  }

  /**
   * Get task by ID
   */
  getById(id: string): Task | null {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid task ID');
    }
    
    const stmt = this.db.prepare('SELECT * FROM tasks WHERE id = ?');
    const row = stmt.get(id) as DatabaseRow | undefined;

    if (!row) return null;

    return this.mapRowToTask(row);
  }

  /**
   * Get task by GitHub item ID
   */
  getByGitHubItemId(githubItemId: string): Task | null {
    if (!githubItemId || typeof githubItemId !== 'string') {
      throw new Error('Invalid GitHub item ID');
    }
    
    const stmt = this.db.prepare('SELECT * FROM tasks WHERE github_item_id = ?');
    const row = stmt.get(githubItemId) as DatabaseRow | undefined;

    if (!row) return null;

    return this.mapRowToTask(row);
  }

  /**
   * Get task by GitHub issue number
   */
  getByGitHubIssueNumber(githubIssueNumber: number): Task | null {
    if (typeof githubIssueNumber !== 'number') {
      throw new Error('Invalid GitHub issue number');
    }
    
    const stmt = this.db.prepare('SELECT * FROM tasks WHERE github_issue_number = ?');
    const row = stmt.get(githubIssueNumber) as DatabaseRow | undefined;

    if (!row) return null;

    return this.mapRowToTask(row);
  }

  /**
   * Get tasks by project
   */
  getByProject(projectId: string, state?: string): Task[] {
    if (!projectId || typeof projectId !== 'string') {
      throw new Error('Invalid project ID');
    }
    
    if (state && typeof state !== 'string') {
      throw new Error('Invalid state parameter');
    }
    
    let query = 'SELECT * FROM tasks WHERE project_id = ?';
    const params: (string | number)[] = [projectId];

    if (state) {
      query += ' AND state = ?';
      params.push(state);
    }

    query += ' ORDER BY created_at DESC';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as DatabaseRow[];

    return rows.map((row) => this.mapRowToTask(row));
  }

  /**
   * Update task
   */
  update(id: string, updates: Partial<CreateTaskInput>): Task | null {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid task ID');
    }
    
    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    if (updates.title !== undefined) {
      fields.push('title = ?');
      values.push(updates.title);
    }
    if (updates.description !== undefined) {
      fields.push('description = ?');
      values.push(updates.description);
    }
    if (updates.state !== undefined) {
      fields.push('state = ?');
      values.push(updates.state);
    }
    if (updates.priority !== undefined) {
      fields.push('priority = ?');
      values.push(updates.priority);
    }
    if (updates.assignedAgent !== undefined) {
      fields.push('assigned_agent = ?');
      values.push(updates.assignedAgent);
    }
    if (updates.workspacePath !== undefined) {
      fields.push('workspace_path = ?');
      values.push(updates.workspacePath);
    }
    if (updates.sessionId !== undefined) {
      fields.push('session_id = ?');
      values.push(updates.sessionId);
    }
    if (updates.filesToModify !== undefined) {
      fields.push('files_to_modify = ?');
      values.push(JSON.stringify(updates.filesToModify));
    }
    if (updates.filesToRead !== undefined) {
      fields.push('files_to_read = ?');
      values.push(JSON.stringify(updates.filesToRead));
    }
    if (updates.filesToIgnore !== undefined) {
      fields.push('files_to_ignore = ?');
      values.push(JSON.stringify(updates.filesToIgnore));
    }
    if (updates.dependencies !== undefined) {
      fields.push('dependencies = ?');
      values.push(JSON.stringify(updates.dependencies));
    }
    if (updates.blockers !== undefined) {
      fields.push('blockers = ?');
      values.push(JSON.stringify(updates.blockers));
    }

    if (fields.length === 0) {
      return this.getById(id);
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    const stmt = this.db.prepare(
      `UPDATE tasks SET ${fields.join(', ')} WHERE id = ?`
    );
    stmt.run(...values);

    return this.getById(id);
  }

  /**
   * Delete task
   */
  delete(id: string): boolean {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid task ID');
    }
    
    const stmt = this.db.prepare('DELETE FROM tasks WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  /**
   * Map database row to Task object
   */
  private mapRowToTask(row: DatabaseRow): Task {
    // Safe JSON parsing with error handling
    const safeParse = (jsonStr: string | null, defaultValue: string[] = []): string[] => {
      if (!jsonStr) return defaultValue;
      try {
        const parsed = JSON.parse(jsonStr);
        return Array.isArray(parsed) ? parsed : defaultValue;
      } catch {
        return defaultValue;
      }
    };
    
    return {
      id: row.id,
      projectId: row.project_id,
      githubItemId: row.github_item_id,
      githubIssueNumber: row.github_issue_number,
      title: row.title,
      description: row.description,
      state: row.state,
      priority: row.priority,
      assignedAgent: row.assigned_agent,
      workspacePath: row.workspace_path,
      sessionId: row.session_id,
      filesToModify: safeParse(row.files_to_modify),
      filesToRead: safeParse(row.files_to_read),
      filesToIgnore: safeParse(row.files_to_ignore),
      dependencies: safeParse(row.dependencies),
      blockers: safeParse(row.blockers),
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }
}
