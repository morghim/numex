import { logger } from '../../utils/logger.js';
import { kpiDashboardService } from '../../services/kpi-dashboard.service.js';

export async function recordTaskOutcomeKpiActivity(
  workspacePath: string,
  payload: {
    taskId: string;
    taskType?: string;
    firstPassSuccess?: boolean;
    reopened?: boolean;
    successful?: boolean;
    totalCost?: number;
    tokenCost?: number;
    runtimeMs?: number;
    projectId?: string | null;
  }
): Promise<void> {
  await kpiDashboardService.recordTaskOutcome(workspacePath, payload);
  logger.info('📊 KPI task outcome recorded', {
    taskId: payload.taskId,
    successful: payload.successful,
    firstPassSuccess: payload.firstPassSuccess,
  });
}

export async function recordSuggestionKpiActivity(
  workspacePath: string,
  payload: {
    taskId?: string | null;
    stage: 'pre' | 'during' | 'post';
    suggestion: string;
    accepted?: boolean;
    projectId?: string | null;
  }
): Promise<void> {
  await kpiDashboardService.recordSuggestionEvent(workspacePath, payload);
}

export async function recordRuleEffectivenessKpiActivity(
  workspacePath: string,
  payload: {
    taskId?: string | null;
    ruleId: string;
    enabled?: boolean;
    preventedFailure?: boolean;
    failureType?: string | null;
    projectId?: string | null;
  }
): Promise<void> {
  await kpiDashboardService.recordRuleEffectivenessEvent(workspacePath, payload);
}

export async function recordSkillRoiKpiActivity(
  workspacePath: string,
  payload: {
    taskId?: string | null;
    skillId: string;
    baselineCycleTimeMs?: number;
    observedCycleTimeMs?: number;
    regressionsPrevented?: number;
    projectId?: string | null;
  }
): Promise<void> {
  await kpiDashboardService.recordSkillRoiEvent(workspacePath, payload);
}

export async function getKpiDashboardActivity(
  workspacePath: string,
  options?: { days?: number; projectId?: string }
): Promise<Record<string, unknown>> {
  return kpiDashboardService.getDashboard(workspacePath, options?.days || 30, options?.projectId);
}

export async function snapshotKpiDashboardActivity(
  workspacePath: string,
  options?: { days?: number; projectId?: string }
): Promise<void> {
  await kpiDashboardService.snapshot(workspacePath, options?.days || 30, options?.projectId);
}
