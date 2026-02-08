/**
 * Knowledge Base Repository
 * Database operations for knowledge base entries
 */

import Database from 'better-sqlite3';
import { DatabaseManager } from '../db.js';

export interface KnowledgeBaseEntry {
  id: string;
  projectId: string;
  taskId: string | null;
  agentId: string;
  contentType: 'api' | 'component' | 'test' | 'decision' | 'documentation' | 'other';
  content: Record<string, any>; // JSON
  metadata: Record<string, any> | null; // JSON
  createdAt: Date;
}

export interface CreateKnowledgeBaseInput {
  id?: string;
  projectId: string;
  taskId?: string | null;
  agentId: string;
  contentType: 'api' | 'component' | 'test' | 'decision' | 'documentation' | 'other';
  content: Record<string, any>;
  metadata?: Record<string, any> | null;
}

export class KnowledgeBaseRepository {
  private db: Database.Database;

  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }

  /**
   * Create a new knowledge base entry
   */
  create(input: CreateKnowledgeBaseInput): KnowledgeBaseEntry {
    const id = input.id || `kb-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    const stmt = this.db.prepare(`
      INSERT INTO knowledge_base (
        id, project_id, task_id, agent_id, content_type, content, metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      input.projectId,
      input.taskId || null,
      input.agentId,
      input.contentType,
      JSON.stringify(input.content),
      input.metadata ? JSON.stringify(input.metadata) : null
    );

    return this.getById(id)!;
  }

  /**
   * Get entry by ID
   */
  getById(id: string): KnowledgeBaseEntry | null {
    const stmt = this.db.prepare('SELECT * FROM knowledge_base WHERE id = ?');
    const row = stmt.get(id) as any;

    if (!row) return null;

    return this.mapRowToEntry(row);
  }

  /**
   * Get entries by project
   */
  getByProject(projectId: string, contentType?: string): KnowledgeBaseEntry[] {
    let query = 'SELECT * FROM knowledge_base WHERE project_id = ?';
    const params: any[] = [projectId];

    if (contentType) {
      query += ' AND content_type = ?';
      params.push(contentType);
    }

    query += ' ORDER BY created_at DESC';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as any[];

    return rows.map((row) => this.mapRowToEntry(row));
  }

  /**
   * Get entries by task
   */
  getByTask(taskId: string): KnowledgeBaseEntry[] {
    const stmt = this.db.prepare(
      'SELECT * FROM knowledge_base WHERE task_id = ? ORDER BY created_at DESC'
    );
    const rows = stmt.all(taskId) as any[];

    return rows.map((row) => this.mapRowToEntry(row));
  }

  /**
   * Get entries by agent
   */
  getByAgent(agentId: string): KnowledgeBaseEntry[] {
    const stmt = this.db.prepare(
      'SELECT * FROM knowledge_base WHERE agent_id = ? ORDER BY created_at DESC'
    );
    const rows = stmt.all(agentId) as any[];

    return rows.map((row) => this.mapRowToEntry(row));
  }

  /**
   * Search entries by content (simple text search)
   */
  search(projectId: string, query: string, contentType?: string): KnowledgeBaseEntry[] {
    let sql = `
      SELECT * FROM knowledge_base 
      WHERE project_id = ? 
      AND (content LIKE ? OR metadata LIKE ?)
    `;
    const params: any[] = [projectId, `%${query}%`, `%${query}%`];

    if (contentType) {
      sql += ' AND content_type = ?';
      params.push(contentType);
    }

    sql += ' ORDER BY created_at DESC LIMIT 50';

    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...params) as any[];

    return rows.map((row) => this.mapRowToEntry(row));
  }

  /**
   * Insert or replace a vector embedding for a knowledge base entry.
   * Requires sqlite-vec extension to be loaded.
   */
  upsertEmbedding(entryId: string, vector: Float32Array): void {
    try {
      // Delete existing embedding if present (vec0 does not support UPSERT)
      this.db.prepare('DELETE FROM kb_embeddings WHERE entry_id = ?').run(entryId);
      this.db.prepare(
        'INSERT INTO kb_embeddings (entry_id, embedding) VALUES (?, ?)'
      ).run(entryId, Buffer.from(vector.buffer));
    } catch (error: any) {
      // Non-fatal: if vec0 table doesn't exist or extension not loaded, skip silently
      if (!error.message?.includes('no such table')) {
        throw error;
      }
    }
  }

  /**
   * Semantic search using vector similarity (requires sqlite-vec).
   * Returns entries ordered by distance (closest first).
   */
  semanticSearch(
    projectId: string,
    queryVector: Float32Array,
    contentType?: string,
    limit: number = 20
  ): Array<KnowledgeBaseEntry & { distance: number }> {
    try {
      // Use a subquery for the vec0 KNN lookup because sqlite-vec requires
      // `k = ?` inside the WHERE clause of the virtual table query itself.
      // Non-vec0 filters (project_id, content_type) are applied in the outer query.
      // We fetch extra candidates (k = limit * 3) to compensate for rows
      // filtered out by the outer WHERE conditions.
      const kCandidates = Math.max(limit * 3, 50);

      let sql = `
        SELECT kb.*, sub.distance
        FROM (
          SELECT entry_id, distance
          FROM kb_embeddings
          WHERE embedding MATCH ? AND k = ?
        ) sub
        JOIN knowledge_base kb ON kb.id = sub.entry_id
        WHERE kb.project_id = ?
      `;
      const params: any[] = [Buffer.from(queryVector.buffer), kCandidates, projectId];

      if (contentType) {
        sql += ' AND kb.content_type = ?';
        params.push(contentType);
      }

      sql += ` ORDER BY sub.distance LIMIT ?`;
      params.push(limit);

      const stmt = this.db.prepare(sql);
      const rows = stmt.all(...params) as any[];

      return rows.map((row) => ({
        ...this.mapRowToEntry(row),
        distance: row.distance as number,
      }));
    } catch (error: any) {
      // If vec0 extension not available, return empty
      if (error.message?.includes('no such table') || error.message?.includes('no such module')) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Delete entry
   */
  delete(id: string): void {
    const stmt = this.db.prepare('DELETE FROM knowledge_base WHERE id = ?');
    stmt.run(id);

    // Also delete associated embedding
    try {
      this.db.prepare('DELETE FROM kb_embeddings WHERE entry_id = ?').run(id);
    } catch {
      // Ignore if vec0 table doesn't exist
    }
  }

  /**
   * Map database row to KnowledgeBaseEntry object
   */
  private mapRowToEntry(row: any): KnowledgeBaseEntry {
    return {
      id: row.id,
      projectId: row.project_id,
      taskId: row.task_id,
      agentId: row.agent_id,
      contentType: row.content_type as KnowledgeBaseEntry['contentType'],
      content: JSON.parse(row.content),
      metadata: row.metadata ? JSON.parse(row.metadata) : null,
      createdAt: new Date(row.created_at),
    };
  }
}
