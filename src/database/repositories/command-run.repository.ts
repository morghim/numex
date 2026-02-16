/**
 * Command Run Repository
 * Stores idempotency state for comment-triggered commands.
 */
 
import { DatabaseManager, type DbInstance } from '../db.js';
 
export type CommandRunStatus = 'processing' | 'done' | 'failed';
export type CommandTargetType = 'issue' | 'pr';
export type CommandType =
  | '/review'
  | '/plan'
  | '/proceed-to-plan'
  | '/fix'
  | '/fix-pr'
  | '/implement'
  | '/continue'
  | '/status'
  | '/rerun'
  | '/diff-summary'
  | '/tests'
  | '/check'
  | '/refactor'
  | '/lint'
  | '/build-and-fix'
  | '/security'
  | '/scope'
  | '/explain'
  | '/summarize'
  | '/closeout'
  | '/commit-push'
  | '/validate-implementation'
  | '/fix-validate';
 
export interface CommandRun {
  id: string;
  projectId: string;
  repo: string;
  targetType: CommandTargetType;
  targetNumber: number;
  command: CommandType;
  commandKey: string;
  sourceCommentId: string | null;
  sourceCommentUrl: string | null;
  status: CommandRunStatus;
  resultUrl: string | null;
  resultJson: Record<string, any> | null;
  createdAt: Date;
}
 
export interface CreateCommandRunInput {
  id?: string;
  projectId: string;
  repo: string;
  targetType: CommandTargetType;
  targetNumber: number;
  command: CommandType;
  commandKey: string;
  sourceCommentId?: string | null;
  sourceCommentUrl?: string | null;
  status: CommandRunStatus;
  resultUrl?: string | null;
  resultJson?: Record<string, any> | null;
}
 
export class CommandRunRepository {
  private db: DbInstance;
 
  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }
 
  getByCommandKey(commandKey: string): CommandRun | null {
    const stmt = this.db.prepare('SELECT * FROM command_runs WHERE command_key = ?');
    const row = stmt.get(commandKey) as any;
    if (!row) return null;
    return this.mapRow(row);
  }

  getRecentByTarget(input: {
    repo: string;
    targetType: CommandTargetType;
    targetNumber: number;
    limit?: number;
  }): CommandRun[] {
    const stmt = this.db.prepare(
      `SELECT * FROM command_runs
       WHERE repo = ? AND target_type = ? AND target_number = ?
       ORDER BY created_at DESC
       LIMIT ?`
    );
    const rows = stmt.all(
      input.repo,
      input.targetType,
      input.targetNumber,
      input.limit ?? 5
    ) as any[];
    return rows.map((r) => this.mapRow(r));
  }

  /** Most recent run for this target and command (e.g. for /fix-validate to load last /validate-implementation). */
  getRecentByTargetAndCommand(input: {
    repo: string;
    targetType: CommandTargetType;
    targetNumber: number;
    command: CommandType;
    limit?: number;
  }): CommandRun[] {
    const stmt = this.db.prepare(
      `SELECT * FROM command_runs
       WHERE repo = ? AND target_type = ? AND target_number = ? AND command = ?
       ORDER BY created_at DESC
       LIMIT ?`
    );
    const rows = stmt.all(
      input.repo,
      input.targetType,
      input.targetNumber,
      input.command,
      input.limit ?? 1
    ) as any[];
    return rows.map((r) => this.mapRow(r));
  }
 
  create(input: CreateCommandRunInput): CommandRun {
    const id = input.id || `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
 
    const stmt = this.db.prepare(`
      INSERT INTO command_runs (
        id, project_id, repo, target_type, target_number,
        command, command_key, source_comment_id, source_comment_url,
        status, result_url, result_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
 
    stmt.run(
      id,
      input.projectId,
      input.repo,
      input.targetType,
      input.targetNumber,
      input.command,
      input.commandKey,
      input.sourceCommentId ?? null,
      input.sourceCommentUrl ?? null,
      input.status,
      input.resultUrl ?? null,
      input.resultJson ? JSON.stringify(input.resultJson) : null
    );
 
    return this.getByCommandKey(input.commandKey)!;
  }
 
  updateStatusByKey(commandKey: string, updates: {
    status: CommandRunStatus;
    resultUrl?: string | null;
    resultJson?: Record<string, any> | null;
  }): CommandRun | null {
    const stmt = this.db.prepare(`
      UPDATE command_runs
      SET status = ?,
          result_url = ?,
          result_json = ?
      WHERE command_key = ?
    `);
 
    stmt.run(
      updates.status,
      updates.resultUrl ?? null,
      updates.resultJson ? JSON.stringify(updates.resultJson) : null,
      commandKey
    );
 
    return this.getByCommandKey(commandKey);
  }
 
  private mapRow(row: any): CommandRun {
    return {
      id: row.id,
      projectId: row.project_id,
      repo: row.repo,
      targetType: row.target_type,
      targetNumber: row.target_number,
      command: row.command,
      commandKey: row.command_key,
      sourceCommentId: row.source_comment_id,
      sourceCommentUrl: row.source_comment_url,
      status: row.status,
      resultUrl: row.result_url,
      resultJson: row.result_json ? JSON.parse(row.result_json) : null,
      createdAt: new Date(row.created_at),
    };
  }
}

