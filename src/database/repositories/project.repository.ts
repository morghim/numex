/**
 * Project Repository
 * Database operations for projects
 */

import * as path from 'path';
import { DatabaseManager, type DbInstance } from '../db.js';

interface DatabaseRow {
  id: string;
  name: string;
  github_repo: string;
  github_project_id: string | null;
  github_project_number: number | null;
  github_project_owner: string | null;
  workspace_path: string;
  database_path: string;
  snapshots_dir: string;
  sessions_file: string;
  analysis: string | null;
  config: string | null;
  created_at: string;
  updated_at: string;
  active: number;
}

export interface Project {
  id: string;
  name: string;
  githubRepo: string;
  githubProjectId: string | null;
  githubProjectNumber: number | null;
  githubProjectOwner: string | null;
  workspacePath: string;
  databasePath: string;
  snapshotsDir: string;
  sessionsFile: string;
  analysis: string | null; // JSON
  config: string | null; // JSON
  createdAt: Date;
  updatedAt: Date;
  active: boolean;
}

export interface CreateProjectInput {
  id: string;
  name: string;
  githubRepo: string;
  githubProjectId?: string | null;
  githubProjectNumber?: number | null;
  githubProjectOwner?: string | null;
  workspacePath: string;
  databasePath: string;
  snapshotsDir: string;
  sessionsFile: string;
  analysis?: string | null;
  config?: string | null;
}

export class ProjectRepository {
  private db: DbInstance;

  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }

  /**
   * Create a new project
   */
  create(input: CreateProjectInput): Project {
    // Input validation
    if (!input.id || typeof input.id !== 'string') {
      throw new Error('Project ID is required');
    }
    if (!input.name || typeof input.name !== 'string' || input.name.trim().length === 0) {
      throw new Error('Project name is required');
    }
    if (!input.githubRepo || typeof input.githubRepo !== 'string') {
      throw new Error('GitHub repository is required');
    }
    if (!input.workspacePath || typeof input.workspacePath !== 'string') {
      throw new Error('Workspace path is required');
    }
    
    const stmt = this.db.prepare(`
      INSERT INTO projects (
        id, name, github_repo, github_project_id, github_project_number, github_project_owner,
        workspace_path, database_path, snapshots_dir, sessions_file, analysis, config
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      input.id,
      input.name,
      input.githubRepo,
      input.githubProjectId || null,
      input.githubProjectNumber || null,
      input.githubProjectOwner || null,
      input.workspacePath,
      input.databasePath,
      input.snapshotsDir,
      input.sessionsFile,
      input.analysis || null,
      input.config || null
    );

    return this.getById(input.id)!;
  }

  /**
   * Get project by ID
   */
  getById(id: string): Project | null {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid project ID');
    }
    
    const stmt = this.db.prepare('SELECT * FROM projects WHERE id = ?');
    const row = stmt.get(id) as DatabaseRow | undefined;

    if (!row) return null;

    return this.mapRowToProject(row);
  }

  /**
   * Get project by name
   */
  getByName(name: string): Project | null {
    if (!name || typeof name !== 'string') {
      throw new Error('Invalid project name');
    }
    
    const stmt = this.db.prepare('SELECT * FROM projects WHERE name = ?');
    const row = stmt.get(name) as DatabaseRow | undefined;

    if (!row) return null;

    return this.mapRowToProject(row);
  }

  /**
   * Get all projects
   */
  getAll(includeInactive = false): Project[] {
    const query = includeInactive
      ? 'SELECT * FROM projects ORDER BY created_at DESC'
      : 'SELECT * FROM projects WHERE active = 1 ORDER BY created_at DESC';

    const stmt = this.db.prepare(query);
    const rows = stmt.all() as DatabaseRow[];

    return rows.map((row) => this.mapRowToProject(row));
  }

  /**
   * Backward-compatible alias used by legacy tests/callers.
   * Path-resilient: resolves input and compares with resolved stored paths so relative/absolute forms match.
   */
  getByWorkspacePath(workspacePath: string): Project | null {
    if (!workspacePath || typeof workspacePath !== 'string') {
      throw new Error('Invalid workspace path');
    }

    const resolved = path.normalize(path.resolve(workspacePath));
    const stmt = this.db.prepare('SELECT * FROM projects WHERE workspace_path = ?');
    const row = stmt.get(workspacePath) as DatabaseRow | undefined;
    if (row) return this.mapRowToProject(row);

    const all = this.getAll();
    const project = all.find((p) => path.resolve(p.workspacePath) === resolved);
    return project ?? null;
  }

  /**
   * Backward-compatible helper for active projects only.
   */
  getActive(): Project[] {
    return this.getAll(false);
  }

  /**
   * Backward-compatible helper for toggling active state.
   */
  setActive(id: string, active: boolean): boolean {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid project ID');
    }

    const stmt = this.db.prepare(
      'UPDATE projects SET active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    );
    const result = stmt.run(active ? 1 : 0, id);
    return result.changes > 0;
  }

  /**
   * Update project
   */
  update(id: string, updates: Partial<CreateProjectInput>): Project | null {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid project ID');
    }
    
    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.githubRepo !== undefined) {
      fields.push('github_repo = ?');
      values.push(updates.githubRepo);
    }
    if (updates.githubProjectId !== undefined) {
      fields.push('github_project_id = ?');
      values.push(updates.githubProjectId);
    }
    if (updates.githubProjectNumber !== undefined) {
      fields.push('github_project_number = ?');
      values.push(updates.githubProjectNumber);
    }
    if (updates.githubProjectOwner !== undefined) {
      fields.push('github_project_owner = ?');
      values.push(updates.githubProjectOwner);
    }
    if (updates.workspacePath !== undefined) {
      fields.push('workspace_path = ?');
      values.push(updates.workspacePath);
    }
    if (updates.analysis !== undefined) {
      fields.push('analysis = ?');
      values.push(updates.analysis);
    }
    if (updates.config !== undefined) {
      fields.push('config = ?');
      values.push(updates.config);
    }

    if (fields.length === 0) {
      return this.getById(id);
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    const stmt = this.db.prepare(
      `UPDATE projects SET ${fields.join(', ')} WHERE id = ?`
    );
    stmt.run(...values);

    return this.getById(id);
  }

  /**
   * Delete project (soft delete)
   */
  delete(id: string): boolean {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid project ID');
    }
    
    const stmt = this.db.prepare('UPDATE projects SET active = 0 WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  /**
   * Hard delete project
   */
  hardDelete(id: string): boolean {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid project ID');
    }
    
    const stmt = this.db.prepare('DELETE FROM projects WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  /**
   * Map database row to Project object
   */
  private mapRowToProject(row: DatabaseRow): Project {
    return {
      id: row.id,
      name: row.name,
      githubRepo: row.github_repo,
      githubProjectId: row.github_project_id,
      githubProjectNumber: row.github_project_number ?? null,
      githubProjectOwner: row.github_project_owner ?? null,
      workspacePath: row.workspace_path,
      databasePath: row.database_path,
      snapshotsDir: row.snapshots_dir,
      sessionsFile: row.sessions_file,
      analysis: row.analysis,
      config: row.config,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      active: Boolean(row.active),
    };
  }
}
