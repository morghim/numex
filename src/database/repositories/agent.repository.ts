/**
 * Agent Repository
 * Database operations for agents
 */

import type * as BetterSqlite3 from 'better-sqlite3';
import { DatabaseManager } from '../db.js';

export interface Agent {
  id: string;
  projectId: string;
  type: string;
  name: string;
  description: string | null;
  enabled: boolean;
  capabilities: Record<string, any>; // JSON
  specializations: string[]; // JSON array
  filePatterns: string[]; // JSON array
  fileMappings: string[]; // JSON array
  labels: string[]; // JSON array
  promptConfig: Record<string, any>; // JSON
  validationConfig: Record<string, any> | null; // JSON
  limitsConfig: Record<string, any>; // JSON
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateAgentInput {
  id?: string;
  projectId: string;
  type: string;
  name: string;
  description?: string | null;
  enabled?: boolean;
  capabilities: Record<string, any>;
  specializations: string[];
  filePatterns: string[];
  fileMappings: string[];
  labels: string[];
  promptConfig: Record<string, any>;
  validationConfig?: Record<string, any> | null;
  limitsConfig: Record<string, any>;
}

export class AgentRepository {
  private db: BetterSqlite3.Database;

  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }

  /**
   * Create a new agent
   */
  create(input: CreateAgentInput): Agent {
    const id = input.id || `agent-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    const stmt = this.db.prepare(`
      INSERT INTO agents (
        id, project_id, type, name, description, enabled,
        capabilities, specializations, file_patterns, file_mappings,
        labels, prompt_config, validation_config, limits_config
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      input.projectId,
      input.type,
      input.name,
      input.description || null,
      input.enabled !== undefined ? (input.enabled ? 1 : 0) : 1,
      JSON.stringify(input.capabilities),
      JSON.stringify(input.specializations),
      JSON.stringify(input.filePatterns),
      JSON.stringify(input.fileMappings),
      JSON.stringify(input.labels),
      JSON.stringify(input.promptConfig),
      input.validationConfig ? JSON.stringify(input.validationConfig) : null,
      JSON.stringify(input.limitsConfig)
    );

    return this.getById(id)!;
  }

  /**
   * Get agent by ID
   */
  getById(id: string): Agent | null {
    const stmt = this.db.prepare('SELECT * FROM agents WHERE id = ?');
    const row = stmt.get(id) as any;

    if (!row) return null;

    return this.mapRowToAgent(row);
  }

  /**
   * Get agent by project and type
   */
  getByProjectAndType(projectId: string, type: string): Agent | null {
    const stmt = this.db.prepare(
      'SELECT * FROM agents WHERE project_id = ? AND type = ?'
    );
    const row = stmt.get(projectId, type) as any;

    if (!row) return null;

    return this.mapRowToAgent(row);
  }

  /**
   * Get all agents for a project
   */
  getByProject(projectId: string, enabledOnly = false): Agent[] {
    const query = enabledOnly
      ? 'SELECT * FROM agents WHERE project_id = ? AND enabled = 1 ORDER BY type'
      : 'SELECT * FROM agents WHERE project_id = ? ORDER BY type';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(projectId) as any[];

    return rows.map((row) => this.mapRowToAgent(row));
  }

  /**
   * Update agent
   */
  update(id: string, updates: Partial<CreateAgentInput>): Agent | null {
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.description !== undefined) {
      fields.push('description = ?');
      values.push(updates.description);
    }
    if (updates.enabled !== undefined) {
      fields.push('enabled = ?');
      values.push(updates.enabled ? 1 : 0);
    }
    if (updates.capabilities !== undefined) {
      fields.push('capabilities = ?');
      values.push(JSON.stringify(updates.capabilities));
    }
    if (updates.specializations !== undefined) {
      fields.push('specializations = ?');
      values.push(JSON.stringify(updates.specializations));
    }
    if (updates.filePatterns !== undefined) {
      fields.push('file_patterns = ?');
      values.push(JSON.stringify(updates.filePatterns));
    }
    if (updates.fileMappings !== undefined) {
      fields.push('file_mappings = ?');
      values.push(JSON.stringify(updates.fileMappings));
    }
    if (updates.labels !== undefined) {
      fields.push('labels = ?');
      values.push(JSON.stringify(updates.labels));
    }
    if (updates.promptConfig !== undefined) {
      fields.push('prompt_config = ?');
      values.push(JSON.stringify(updates.promptConfig));
    }
    if (updates.validationConfig !== undefined) {
      fields.push('validation_config = ?');
      values.push(updates.validationConfig ? JSON.stringify(updates.validationConfig) : null);
    }
    if (updates.limitsConfig !== undefined) {
      fields.push('limits_config = ?');
      values.push(JSON.stringify(updates.limitsConfig));
    }

    if (fields.length === 0) {
      return this.getById(id);
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    const stmt = this.db.prepare(
      `UPDATE agents SET ${fields.join(', ')} WHERE id = ?`
    );
    stmt.run(...values);

    return this.getById(id);
  }

  /**
   * Delete agent
   */
  delete(id: string): boolean {
    const stmt = this.db.prepare('DELETE FROM agents WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  /**
   * Map database row to Agent object
   */
  private mapRowToAgent(row: any): Agent {
    return {
      id: row.id,
      projectId: row.project_id,
      type: row.type,
      name: row.name,
      description: row.description,
      enabled: Boolean(row.enabled),
      capabilities: JSON.parse(row.capabilities),
      specializations: JSON.parse(row.specializations),
      filePatterns: JSON.parse(row.file_patterns),
      fileMappings: JSON.parse(row.file_mappings),
      labels: JSON.parse(row.labels),
      promptConfig: JSON.parse(row.prompt_config),
      validationConfig: row.validation_config ? JSON.parse(row.validation_config) : null,
      limitsConfig: JSON.parse(row.limits_config),
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }
}
