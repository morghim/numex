import type { DbInstance } from '../db.js';

export interface TaskOutcomeInput {
  projectId?: string | null;
  taskId: string;
  taskType?: string;
  firstPassSuccess?: boolean;
  reopened?: boolean;
  successful?: boolean;
  totalCost?: number;
  tokenCost?: number;
  runtimeMs?: number;
}

export interface SuggestionEventInput {
  projectId?: string | null;
  taskId?: string | null;
  stage: 'pre' | 'during' | 'post';
  suggestion: string;
  accepted?: boolean;
}

export interface RuleEffectivenessEventInput {
  projectId?: string | null;
  taskId?: string | null;
  ruleId: string;
  enabled?: boolean;
  preventedFailure?: boolean;
  failureType?: string | null;
}

export interface SkillRoiEventInput {
  projectId?: string | null;
  taskId?: string | null;
  skillId: string;
  baselineCycleTimeMs?: number;
  observedCycleTimeMs?: number;
  regressionsPrevented?: number;
}

function boolInt(value: boolean | undefined): number {
  return value ? 1 : 0;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export class KpiRepository {
  private db: DbInstance;

  constructor(dbManager: any) {
    this.db = dbManager.getDatabase();
  }

  recordTaskOutcome(input: TaskOutcomeInput): void {
    const stmt = this.db.prepare(`
      INSERT INTO kpi_task_outcomes (
        id, project_id, task_id, task_type, first_pass_success, reopened, successful, total_cost, token_cost, runtime_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      makeId('kto'),
      input.projectId || null,
      input.taskId,
      input.taskType || 'general',
      boolInt(input.firstPassSuccess),
      boolInt(input.reopened),
      boolInt(input.successful),
      input.totalCost || 0,
      input.tokenCost || 0,
      input.runtimeMs || 0
    );
  }

  recordSuggestionEvent(input: SuggestionEventInput): void {
    const stmt = this.db.prepare(`
      INSERT INTO suggestion_events (id, project_id, task_id, stage, suggestion, accepted)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      makeId('sug'),
      input.projectId || null,
      input.taskId || null,
      input.stage,
      input.suggestion,
      boolInt(input.accepted)
    );
  }

  recordRuleEffectivenessEvent(input: RuleEffectivenessEventInput): void {
    const stmt = this.db.prepare(`
      INSERT INTO rule_effectiveness_events (id, project_id, task_id, rule_id, enabled, prevented_failure, failure_type)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      makeId('rule_eff'),
      input.projectId || null,
      input.taskId || null,
      input.ruleId,
      boolInt(input.enabled !== false),
      boolInt(input.preventedFailure),
      input.failureType || null
    );
  }

  recordSkillRoiEvent(input: SkillRoiEventInput): void {
    const stmt = this.db.prepare(`
      INSERT INTO skill_roi_events (
        id, project_id, task_id, skill_id, baseline_cycle_time_ms, observed_cycle_time_ms, regressions_prevented
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      makeId('skill_roi'),
      input.projectId || null,
      input.taskId || null,
      input.skillId,
      input.baselineCycleTimeMs || 0,
      input.observedCycleTimeMs || 0,
      input.regressionsPrevented || 0
    );
  }

  getDashboardMetrics(projectId?: string | null, days = 30): Record<string, unknown> {
    const windowStartExpr = `datetime('now', '-${Math.max(1, days)} days')`;
    const projectClause = projectId ? ' AND project_id = ?' : '';

    const taskTypeRows = this.db
      .prepare(
        `SELECT task_type,
                COUNT(*) AS total,
                AVG(first_pass_success) * 100.0 AS first_pass_success_rate,
                AVG(reopened) * 100.0 AS reopen_rate
         FROM kpi_task_outcomes
         WHERE created_at >= ${windowStartExpr}${projectClause}
         GROUP BY task_type
         ORDER BY total DESC`
      )
      .all(...(projectId ? [projectId] : [])) as Array<Record<string, unknown>>;

    const suggestionRows = this.db
      .prepare(
        `SELECT stage,
                COUNT(*) AS total,
                AVG(accepted) * 100.0 AS acceptance_rate
         FROM suggestion_events
         WHERE created_at >= ${windowStartExpr}${projectClause}
         GROUP BY stage
         ORDER BY stage ASC`
      )
      .all(...(projectId ? [projectId] : [])) as Array<Record<string, unknown>>;

    const ruleSummary = this.db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS enabled_count,
                SUM(CASE WHEN enabled = 1 AND prevented_failure = 1 THEN 1 ELSE 0 END) AS effective_count
         FROM rule_effectiveness_events
         WHERE created_at >= ${windowStartExpr}${projectClause}`
      )
      .get(...(projectId ? [projectId] : [])) as Record<string, number> | undefined;

    const skillSummary = this.db
      .prepare(
        `SELECT COUNT(*) AS total,
                AVG(CASE
                      WHEN baseline_cycle_time_ms > 0
                      THEN ((baseline_cycle_time_ms - observed_cycle_time_ms) * 100.0 / baseline_cycle_time_ms)
                      ELSE NULL
                    END) AS avg_time_saved_pct,
                SUM(regressions_prevented) AS regressions_prevented
         FROM skill_roi_events
         WHERE created_at >= ${windowStartExpr}${projectClause}`
      )
      .get(...(projectId ? [projectId] : [])) as Record<string, number> | undefined;

    const costSummary = this.db
      .prepare(
        `SELECT SUM(total_cost) AS total_cost,
                SUM(successful) AS successful_tasks
         FROM kpi_task_outcomes
         WHERE created_at >= ${windowStartExpr}${projectClause}`
      )
      .get(...(projectId ? [projectId] : [])) as Record<string, number> | undefined;

    const overallTaskSummary = this.db
      .prepare(
        `SELECT COUNT(*) AS total_tasks,
                AVG(first_pass_success) * 100.0 AS first_pass_success_rate,
                AVG(reopened) * 100.0 AS reopen_rate
         FROM kpi_task_outcomes
         WHERE created_at >= ${windowStartExpr}${projectClause}`
      )
      .get(...(projectId ? [projectId] : [])) as Record<string, number> | undefined;

    const costPerSuccessfulTask =
      (costSummary?.successful_tasks || 0) > 0
        ? (costSummary?.total_cost || 0) / (costSummary?.successful_tasks || 1)
        : 0;

    return {
      timeWindowDays: days,
      totals: {
        tasks: overallTaskSummary?.total_tasks || 0,
        firstPassSuccessRate: overallTaskSummary?.first_pass_success_rate || 0,
        reopenRate: overallTaskSummary?.reopen_rate || 0,
        suggestionAcceptanceRate:
          suggestionRows.length > 0
            ? suggestionRows.reduce((sum, row) => sum + Number(row.acceptance_rate || 0), 0) /
              suggestionRows.length
            : 0,
        ruleEffectivenessRate:
          Number(ruleSummary?.enabled_count || 0) > 0
            ? (Number(ruleSummary?.effective_count || 0) * 100.0) /
              Number(ruleSummary?.enabled_count || 1)
            : 0,
        skillAvgTimeSavedPct: Number(skillSummary?.avg_time_saved_pct || 0),
        skillRegressionsPrevented: Number(skillSummary?.regressions_prevented || 0),
        costPerSuccessfulTask,
      },
      byTaskType: taskTypeRows.map((row) => ({
        taskType: row.task_type || 'general',
        total: Number(row.total || 0),
        firstPassSuccessRate: Number(row.first_pass_success_rate || 0),
        reopenRate: Number(row.reopen_rate || 0),
      })),
      suggestionByStage: suggestionRows.map((row) => ({
        stage: row.stage,
        total: Number(row.total || 0),
        acceptanceRate: Number(row.acceptance_rate || 0),
      })),
    };
  }

  snapshotMetrics(projectId: string | null, periodStart: string, periodEnd: string, metrics: unknown): void {
    const stmt = this.db.prepare(`
      INSERT INTO kpi_snapshots (id, project_id, period_start, period_end, metrics_json)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(
      makeId('kpi_snap'),
      projectId || null,
      periodStart,
      periodEnd,
      JSON.stringify(metrics || {})
    );
  }
}
