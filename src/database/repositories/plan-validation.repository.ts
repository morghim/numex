/**
 * Plan Validation Repository
 * Stores validation result + timestamp for plan validation (Issue #90).
 * Used to gate "create issues from plan" on approval and to apply timeout/skip behavior.
 */

import { DatabaseManager, type DbInstance } from '../db.js';
import { config } from '../../config/index.js';

export type PlanValidationResult = 'pending' | 'approved' | 'rejected' | 'skipped';

export interface PlanValidation {
  id: string;
  projectId: string;
  taskId: string;
  repo: string;
  issueNumber: number;
  planCompletedAt: string;
  validationResult: PlanValidationResult;
  validationResultAt: string | null;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlanValidationInput {
  projectId: string;
  taskId: string;
  repo: string;
  issueNumber: number;
  planCompletedAt: string;
  validationResult?: PlanValidationResult;
  reason?: string | null;
}

export interface PlanValidationDecision {
  result: PlanValidationResult;
  resultAt: string;
  reason: string | null;
  fromTimeout: boolean;
}

export class PlanValidationRepository {
  private db: DbInstance;

  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }

  create(input: CreatePlanValidationInput): PlanValidation {
    const id = `pv-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
    const result = input.validationResult ?? 'pending';
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO plan_validations (
        id, project_id, task_id, repo, issue_number,
        plan_completed_at, validation_result, validation_result_at, reason,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      input.projectId,
      input.taskId,
      input.repo,
      input.issueNumber,
      input.planCompletedAt,
      result,
      result === 'pending' ? null : now,
      input.reason ?? null,
      now,
      now
    );
    return this.getByTaskId(input.projectId, input.taskId)!;
  }

  getByTaskId(projectId: string, taskId: string): PlanValidation | null {
    const row = this.db.prepare(
      'SELECT * FROM plan_validations WHERE project_id = ? AND task_id = ?'
    ).get(projectId, taskId) as any;
    return row ? this.mapRow(row) : null;
  }

  updateResult(projectId: string, taskId: string, result: PlanValidationResult, reason?: string | null): PlanValidation | null {
    const now = new Date().toISOString();
    this.db.prepare(`
      UPDATE plan_validations
      SET validation_result = ?, validation_result_at = ?, reason = ?, updated_at = ?
      WHERE project_id = ? AND task_id = ?
    `).run(result, now, reason ?? null, now, projectId, taskId);
    return this.getByTaskId(projectId, taskId);
  }

  /**
   * Get current validation decision, applying timeout/skip if no result yet and timeout elapsed.
   * Returns the stored or computed decision so "create issues" can gate on it.
   * Future: optional reminder comment shortly before timeout (e.g. 1h before) could be implemented
   * via a scheduled job that finds pending rows where plan_completed_at + (timeout - offset) is near now.
   */
  getOrSetWithTimeout(projectId: string, taskId: string): PlanValidationDecision | null {
    const record = this.getByTaskId(projectId, taskId);
    if (!record) return null;

    if (record.validationResult !== 'pending') {
      return {
        result: record.validationResult,
        resultAt: record.validationResultAt!,
        reason: record.reason,
        fromTimeout: false,
      };
    }

    const timeoutMs = config.planValidationTimeoutMs ?? 86400000;
    const planCompletedTime = new Date(record.planCompletedAt).getTime();
    const elapsed = Date.now() - planCompletedTime;
    if (elapsed < timeoutMs) {
      return null; // still waiting
    }

    const skipBehavior = config.planValidationSkipIfTimeout ?? 'skip-create';
    const result: PlanValidationResult = skipBehavior === 'approve' ? 'approved' : skipBehavior === 'reject' ? 'rejected' : 'skipped';
    const now = new Date().toISOString();
    const reason = `Timeout after ${Math.round(elapsed / 1000 / 60)}m; applied ${skipBehavior}`;
    this.updateResult(projectId, taskId, result, reason);
    return {
      result,
      resultAt: now,
      reason,
      fromTimeout: true,
    };
  }

  private mapRow(row: any): PlanValidation {
    return {
      id: row.id,
      projectId: row.project_id,
      taskId: row.task_id,
      repo: row.repo,
      issueNumber: row.issue_number,
      planCompletedAt: row.plan_completed_at,
      validationResult: row.validation_result,
      validationResultAt: row.validation_result_at,
      reason: row.reason,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
