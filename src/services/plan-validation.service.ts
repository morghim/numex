/**
 * Plan Validation Service (Issue #90)
 * Saves and retrieves plan validation result + timestamp; applies timeout/skip behavior.
 */

import * as path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { mapWorkspacePath } from '../utils/workspace-path.js';
import {
  PlanValidationRepository,
  type PlanValidation,
  type PlanValidationResult,
  type PlanValidationDecision,
} from '../database/repositories/plan-validation.repository.js';

export interface SavePendingInput {
  workspacePath: string;
  projectId: string;
  taskId: string;
  repo: string;
  issueNumber: number;
  /** Optional: set result immediately (e.g. 'approved' when skipHumanValidation, or automated decision). */
  validationResult?: PlanValidationResult;
  /** Optional: reason for the result (e.g. from automated validation). */
  reason?: string | null;
}

export class PlanValidationService {
  async savePending(input: SavePendingInput): Promise<PlanValidation> {
    const resolved = path.resolve(mapWorkspacePath(input.workspacePath));
    const dbManager = createProjectDatabase(resolved);
    await dbManager.initialize();
    try {
      const repo = new PlanValidationRepository(dbManager);
      const now = new Date().toISOString();
      return repo.create({
        projectId: input.projectId,
        taskId: input.taskId,
        repo: input.repo,
        issueNumber: input.issueNumber,
        planCompletedAt: now,
        validationResult: input.validationResult ?? 'pending',
        reason: input.reason ?? null,
      });
    } finally {
      dbManager.close();
    }
  }

  async getOrSetWithTimeout(workspacePath: string, projectId: string, taskId: string): Promise<PlanValidationDecision | null> {
    const resolved = path.resolve(mapWorkspacePath(workspacePath));
    const dbManager = createProjectDatabase(resolved);
    await dbManager.initialize();
    try {
      const repo = new PlanValidationRepository(dbManager);
      return repo.getOrSetWithTimeout(projectId, taskId);
    } finally {
      dbManager.close();
    }
  }

  async updateResult(workspacePath: string, projectId: string, taskId: string, result: PlanValidationResult, reason?: string | null): Promise<PlanValidation | null> {
    const resolved = path.resolve(mapWorkspacePath(workspacePath));
    const dbManager = createProjectDatabase(resolved);
    await dbManager.initialize();
    try {
      const repo = new PlanValidationRepository(dbManager);
      return repo.updateResult(projectId, taskId, result, reason);
    } finally {
      dbManager.close();
    }
  }
}

export const planValidationService = new PlanValidationService();
