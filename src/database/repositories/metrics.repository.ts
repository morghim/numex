/**
 * Metrics Repository
 * Database operations for metrics
 */

import { Database } from 'better-sqlite3';
import { AgentMetrics, TaskMetrics, CostMetrics } from '../../services/metrics.service.js';

export interface TaskMetricsRecord {
  id: string;
  taskId: string;
  agentId: string;
  duration: number;
  success: boolean;
  resourceUsage?: string; // JSON
  createdAt: Date;
}

export interface AgentMetricsRecord {
  agentId: string;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  totalDuration: number;
  lastUpdated: Date;
}

export interface CostMetricsRecord {
  id: string;
  date: string;
  agentId?: string;
  projectId?: string;
  cost: number;
  currency: string;
  breakdown?: string; // JSON
  createdAt: Date;
}

export class MetricsRepository {
  private db: Database;

  constructor(dbManager: any) {
    this.db = dbManager.getDatabase();
  }

  /**
   * Record task metrics
   */
  recordTaskMetrics(metrics: {
    taskId: string;
    agentId: string;
    duration: number;
    success: boolean;
    resourceUsage?: {
      tokens?: number;
      apiCalls?: number;
    };
  }): void {
    const stmt = this.db.prepare(`
      INSERT INTO task_metrics (id, task_id, agent_id, duration, success, resource_usage, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const id = `tm_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const resourceUsageJson = metrics.resourceUsage
      ? JSON.stringify(metrics.resourceUsage)
      : null;

    stmt.run(
      id,
      metrics.taskId,
      metrics.agentId,
      metrics.duration,
      metrics.success ? 1 : 0,
      resourceUsageJson,
      new Date().toISOString()
    );
  }

  /**
   * Get task metrics
   */
  getTaskMetrics(taskId: string): TaskMetrics | null {
    const stmt = this.db.prepare(`
      SELECT * FROM task_metrics
      WHERE task_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `);

    const row = stmt.get(taskId) as any;
    if (!row) return null;

    return {
      taskId: row.task_id,
      duration: row.duration,
      success: row.success === 1,
      agentId: row.agent_id,
      resourceUsage: row.resource_usage
        ? JSON.parse(row.resource_usage)
        : undefined,
    };
  }

  /**
   * Update agent metrics
   */
  updateAgentMetrics(
    agentId: string,
    updates: {
      totalTasks?: number;
      completedTasks?: number;
      failedTasks?: number;
      totalDuration?: number;
    }
  ): void {
    // Get existing metrics
    const existing = this.db
      .prepare('SELECT * FROM agent_metrics WHERE agent_id = ?')
      .get(agentId) as any;

    if (existing) {
      // Update existing
      const stmt = this.db.prepare(`
        UPDATE agent_metrics
        SET total_tasks = total_tasks + ?,
            completed_tasks = completed_tasks + ?,
            failed_tasks = failed_tasks + ?,
            total_duration = total_duration + ?,
            last_updated = ?
        WHERE agent_id = ?
      `);

      stmt.run(
        updates.totalTasks || 0,
        updates.completedTasks || 0,
        updates.failedTasks || 0,
        updates.totalDuration || 0,
        new Date().toISOString(),
        agentId
      );
    } else {
      // Create new
      const stmt = this.db.prepare(`
        INSERT INTO agent_metrics (agent_id, total_tasks, completed_tasks, failed_tasks, total_duration, last_updated)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        agentId,
        updates.totalTasks || 0,
        updates.completedTasks || 0,
        updates.failedTasks || 0,
        updates.totalDuration || 0,
        new Date().toISOString()
      );
    }
  }

  /**
   * Get agent metrics
   */
  async getAgentMetrics(
    agentId: string,
    timeRange?: { start: Date; end: Date }
  ): Promise<AgentMetrics | null> {
    let query = `
      SELECT 
        am.agent_id,
        am.total_tasks,
        am.completed_tasks,
        am.failed_tasks,
        am.total_duration,
        CASE 
          WHEN am.total_tasks > 0 THEN (am.completed_tasks * 100.0 / am.total_tasks)
          ELSE 0
        END as success_rate,
        CASE
          WHEN am.completed_tasks > 0 THEN (am.total_duration / am.completed_tasks)
          ELSE 0
        END as avg_completion_time
      FROM agent_metrics am
      WHERE am.agent_id = ?
    `;

    const params: any[] = [agentId];

    if (timeRange) {
      query += ` AND EXISTS (
        SELECT 1 FROM task_metrics tm
        WHERE tm.agent_id = am.agent_id
        AND tm.created_at >= ?
        AND tm.created_at <= ?
      )`;
      params.push(timeRange.start.toISOString(), timeRange.end.toISOString());
    }

    const stmt = this.db.prepare(query);
    const row = stmt.get(...params) as any;

    if (!row) return null;

    return {
      agentId: row.agent_id,
      successRate: row.success_rate || 0,
      averageCompletionTime: row.avg_completion_time || 0,
      totalTasks: row.total_tasks || 0,
      completedTasks: row.completed_tasks || 0,
      failedTasks: row.failed_tasks || 0,
    };
  }

  /**
   * Record cost metrics
   */
  recordCostMetrics(cost: CostMetrics): void {
    const stmt = this.db.prepare(`
      INSERT INTO cost_metrics (id, date, agent_id, project_id, cost, currency, breakdown, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const id = `cm_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const breakdownJson = cost.breakdown ? JSON.stringify(cost.breakdown) : null;

    stmt.run(
      id,
      cost.date,
      cost.agentId || null,
      cost.projectId || null,
      cost.cost,
      cost.currency,
      breakdownJson,
      new Date().toISOString()
    );
  }

  /**
   * Get cost metrics
   */
  getCostMetrics(
    timeRange?: { start: Date; end: Date },
    agentId?: string,
    projectId?: string
  ): CostMetrics[] {
    let query = 'SELECT * FROM cost_metrics WHERE 1=1';
    const params: any[] = [];

    if (timeRange) {
      query += ' AND date >= ? AND date <= ?';
      params.push(timeRange.start.toISOString(), timeRange.end.toISOString());
    }

    if (agentId) {
      query += ' AND agent_id = ?';
      params.push(agentId);
    }

    if (projectId) {
      query += ' AND project_id = ?';
      params.push(projectId);
    }

    query += ' ORDER BY date DESC';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as any[];

    return rows.map((row) => ({
      date: row.date,
      agentId: row.agent_id || undefined,
      projectId: row.project_id || undefined,
      cost: row.cost,
      currency: row.currency,
      breakdown: row.breakdown ? JSON.parse(row.breakdown) : undefined,
    }));
  }

  /**
   * Get dashboard metrics
   */
  getDashboardMetrics(): {
    totalTasks: number;
    completedTasks: number;
    failedTasks: number;
    averageCompletionTime: number;
    totalCost: number;
    topAgents: Array<{ agentId: string; successRate: number }>;
  } {
    // Get task summary
    const taskSummary = this.db
      .prepare(`
        SELECT 
          COUNT(*) as total_tasks,
          SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as completed_tasks,
          SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as failed_tasks,
          AVG(CASE WHEN success = 1 THEN duration ELSE NULL END) as avg_completion_time
        FROM task_metrics
      `)
      .get() as any;

    // Get total cost
    const costSummary = this.db
      .prepare(`
        SELECT SUM(cost) as total_cost
        FROM cost_metrics
      `)
      .get() as any;

    // Get top agents
    const topAgents = this.db
      .prepare(`
        SELECT 
          agent_id,
          CASE 
            WHEN total_tasks > 0 THEN (completed_tasks * 100.0 / total_tasks)
            ELSE 0
          END as success_rate
        FROM agent_metrics
        WHERE total_tasks > 0
        ORDER BY success_rate DESC
        LIMIT 5
      `)
      .all() as any[];

    return {
      totalTasks: taskSummary?.total_tasks || 0,
      completedTasks: taskSummary?.completed_tasks || 0,
      failedTasks: taskSummary?.failed_tasks || 0,
      averageCompletionTime: taskSummary?.avg_completion_time || 0,
      totalCost: costSummary?.total_cost || 0,
      topAgents: topAgents.map((a) => ({
        agentId: a.agent_id,
        successRate: a.success_rate || 0,
      })),
    };
  }

  /**
   * Get task completion trends over time
   */
  getTaskCompletionTrends(
    timeRange?: { start: Date; end: Date },
    groupBy: 'day' | 'week' | 'month' = 'day'
  ): Array<{ date: string; completed: number; failed: number; total: number }> {
    let dateFormat = "strftime('%Y-%m-%d', created_at)";
    if (groupBy === 'week') {
      dateFormat = "strftime('%Y-W%W', created_at)";
    } else if (groupBy === 'month') {
      dateFormat = "strftime('%Y-%m', created_at)";
    }

    let query = `
      SELECT 
        ${dateFormat} as date,
        SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as failed,
        COUNT(*) as total
      FROM task_metrics
      WHERE 1=1
    `;
    const params: any[] = [];

    if (timeRange) {
      query += ' AND created_at >= ? AND created_at <= ?';
      params.push(timeRange.start.toISOString(), timeRange.end.toISOString());
    }

    query += ` GROUP BY ${dateFormat} ORDER BY date ASC`;

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as any[];

    return rows.map((row) => ({
      date: row.date,
      completed: row.completed || 0,
      failed: row.failed || 0,
      total: row.total || 0,
    }));
  }

  /**
   * Get agent performance comparison
   */
  getAllAgentsMetrics(
    timeRange?: { start: Date; end: Date }
  ): Array<{
    agentId: string;
    successRate: number;
    averageCompletionTime: number;
    totalTasks: number;
    completedTasks: number;
    failedTasks: number;
    efficiency: number; // tasks per hour
  }> {
    let query = `
      SELECT 
        am.agent_id,
        am.total_tasks,
        am.completed_tasks,
        am.failed_tasks,
        am.total_duration,
        CASE 
          WHEN am.total_tasks > 0 THEN (am.completed_tasks * 100.0 / am.total_tasks)
          ELSE 0
        END as success_rate,
        CASE
          WHEN am.completed_tasks > 0 THEN (am.total_duration / am.completed_tasks)
          ELSE 0
        END as avg_completion_time
      FROM agent_metrics am
      WHERE am.total_tasks > 0
    `;
    const params: any[] = [];

    if (timeRange) {
      query += ` AND EXISTS (
        SELECT 1 FROM task_metrics tm
        WHERE tm.agent_id = am.agent_id
        AND tm.created_at >= ?
        AND tm.created_at <= ?
      )`;
      params.push(timeRange.start.toISOString(), timeRange.end.toISOString());
    }

    query += ' ORDER BY success_rate DESC, avg_completion_time ASC';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as any[];

    return rows.map((row) => {
      const avgTimeHours = (row.avg_completion_time || 0) / (1000 * 60 * 60);
      const efficiency = avgTimeHours > 0 ? row.completed_tasks / avgTimeHours : 0;

      return {
        agentId: row.agent_id,
        successRate: row.success_rate || 0,
        averageCompletionTime: row.avg_completion_time || 0,
        totalTasks: row.total_tasks || 0,
        completedTasks: row.completed_tasks || 0,
        failedTasks: row.failed_tasks || 0,
        efficiency: efficiency || 0,
      };
    });
  }

  /**
   * Get cost trends over time
   */
  getCostTrends(
    timeRange?: { start: Date; end: Date },
    groupBy: 'day' | 'week' | 'month' = 'day'
  ): Array<{ date: string; cost: number; currency: string }> {
    let dateFormat = "strftime('%Y-%m-%d', date)";
    if (groupBy === 'week') {
      dateFormat = "strftime('%Y-W%W', date)";
    } else if (groupBy === 'month') {
      dateFormat = "strftime('%Y-%m', date)";
    }

    let query = `
      SELECT 
        ${dateFormat} as date,
        SUM(cost) as cost,
        currency
      FROM cost_metrics
      WHERE 1=1
    `;
    const params: any[] = [];

    if (timeRange) {
      query += ' AND date >= ? AND date <= ?';
      params.push(timeRange.start.toISOString().split('T')[0], timeRange.end.toISOString().split('T')[0]);
    }

    query += ` GROUP BY ${dateFormat}, currency ORDER BY date ASC`;

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as any[];

    return rows.map((row) => ({
      date: row.date,
      cost: row.cost || 0,
      currency: row.currency || 'USD',
    }));
  }

  /**
   * Get efficiency metrics (tasks per hour, average time, etc.)
   */
  getEfficiencyMetrics(
    timeRange?: { start: Date; end: Date }
  ): {
    averageTasksPerHour: number;
    averageCompletionTime: number;
    peakEfficiencyHour: number;
    totalResourceUsage: {
      tokens: number;
      apiCalls: number;
    };
  } {
    let query = `
      SELECT 
        COUNT(*) as total_tasks,
        AVG(CASE WHEN success = 1 THEN duration ELSE NULL END) as avg_completion_time,
        SUM(CASE WHEN resource_usage IS NOT NULL THEN 1 ELSE 0 END) as tasks_with_resources
      FROM task_metrics
      WHERE 1=1
    `;
    const params: any[] = [];

    if (timeRange) {
      query += ' AND created_at >= ? AND created_at <= ?';
      params.push(timeRange.start.toISOString(), timeRange.end.toISOString());
    }

    const summary = this.db.prepare(query).get(...params) as any;

    // Calculate tasks per hour
    const timeSpanMs = timeRange
      ? timeRange.end.getTime() - timeRange.start.getTime()
      : Date.now() - (30 * 24 * 60 * 60 * 1000); // Default to 30 days
    const timeSpanHours = timeSpanMs / (1000 * 60 * 60);
    const averageTasksPerHour = timeSpanHours > 0 ? (summary?.total_tasks || 0) / timeSpanHours : 0;

    // Get peak efficiency hour
    const peakHourQuery = `
      SELECT 
        CAST(strftime('%H', created_at) AS INTEGER) as hour,
        COUNT(*) as task_count
      FROM task_metrics
      WHERE success = 1
      ${timeRange ? 'AND created_at >= ? AND created_at <= ?' : ''}
      GROUP BY hour
      ORDER BY task_count DESC
      LIMIT 1
    `;
    const peakHourParams = timeRange
      ? [timeRange.start.toISOString(), timeRange.end.toISOString()]
      : [];
    const peakHour = this.db.prepare(peakHourQuery).get(...peakHourParams) as any;

    // Get resource usage
    const resourceQuery = `
      SELECT resource_usage
      FROM task_metrics
      WHERE resource_usage IS NOT NULL
      ${timeRange ? 'AND created_at >= ? AND created_at <= ?' : ''}
    `;
    const resourceRows = this.db.prepare(resourceQuery).all(...peakHourParams) as any[];
    
    let totalTokens = 0;
    let totalApiCalls = 0;
    resourceRows.forEach((row) => {
      try {
        const usage = JSON.parse(row.resource_usage);
        totalTokens += usage.tokens || 0;
        totalApiCalls += usage.apiCalls || 0;
      } catch {
        // Ignore parse errors
      }
    });

    return {
      averageTasksPerHour: averageTasksPerHour,
      averageCompletionTime: summary?.avg_completion_time || 0,
      peakEfficiencyHour: peakHour?.hour || 0,
      totalResourceUsage: {
        tokens: totalTokens,
        apiCalls: totalApiCalls,
      },
    };
  }
}
