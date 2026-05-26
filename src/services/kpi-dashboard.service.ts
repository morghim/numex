import * as path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { mapWorkspacePath } from '../utils/workspace-path.js';
import { KpiRepository, type TaskOutcomeInput, type SuggestionEventInput, type RuleEffectivenessEventInput, type SkillRoiEventInput } from '../database/repositories/kpi.repository.js';

export class KpiDashboardService {
  private getDbManager(workspacePath: string) {
    const mapped = mapWorkspacePath(workspacePath);
    return createProjectDatabase(path.resolve(mapped));
  }

  private resolveProjectId(workspacePath: string, projectId?: string | null): string | null {
    if (projectId) return projectId;
    return path.resolve(mapWorkspacePath(workspacePath));
  }

  async recordTaskOutcome(workspacePath: string, input: TaskOutcomeInput): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const repo = new KpiRepository(dbManager);
      repo.recordTaskOutcome({
        ...input,
        projectId: this.resolveProjectId(workspacePath, input.projectId),
      });
    } finally {
      dbManager.close();
    }
  }

  async recordSuggestionEvent(workspacePath: string, input: SuggestionEventInput): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const repo = new KpiRepository(dbManager);
      repo.recordSuggestionEvent({
        ...input,
        projectId: this.resolveProjectId(workspacePath, input.projectId),
      });
    } finally {
      dbManager.close();
    }
  }

  async recordRuleEffectivenessEvent(workspacePath: string, input: RuleEffectivenessEventInput): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const repo = new KpiRepository(dbManager);
      repo.recordRuleEffectivenessEvent({
        ...input,
        projectId: this.resolveProjectId(workspacePath, input.projectId),
      });
    } finally {
      dbManager.close();
    }
  }

  async recordSkillRoiEvent(workspacePath: string, input: SkillRoiEventInput): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const repo = new KpiRepository(dbManager);
      repo.recordSkillRoiEvent({
        ...input,
        projectId: this.resolveProjectId(workspacePath, input.projectId),
      });
    } finally {
      dbManager.close();
    }
  }

  async getDashboard(workspacePath: string, days = 30, projectId?: string): Promise<Record<string, unknown>> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const repo = new KpiRepository(dbManager);
      const resolvedProjectId = this.resolveProjectId(workspacePath, projectId || null);
      return repo.getDashboardMetrics(resolvedProjectId, days);
    } finally {
      dbManager.close();
    }
  }

  async snapshot(workspacePath: string, days = 30, projectId?: string): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const repo = new KpiRepository(dbManager);
      const resolvedProjectId = this.resolveProjectId(workspacePath, projectId || null);
      const metrics = repo.getDashboardMetrics(resolvedProjectId, days);
      const now = new Date();
      const periodEnd = now.toISOString();
      const periodStart = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
      repo.snapshotMetrics(resolvedProjectId, periodStart, periodEnd, metrics);
    } finally {
      dbManager.close();
    }
  }
}

export const kpiDashboardService = new KpiDashboardService();
