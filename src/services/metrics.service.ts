/**
 * Metrics Service
 * Tracks agent performance, task metrics, and AI usage costs
 */

import { createProjectDatabase } from '../database/db.js';
import { MetricsRepository } from '../database/repositories/metrics.repository.js';
import { logger } from '../utils/logger.js';

export interface AgentMetrics {
  agentId: string;
  successRate: number;
  averageCompletionTime: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
}

export interface TaskMetrics {
  taskId: string;
  duration: number;
  success: boolean;
  agentId: string;
  resourceUsage?: {
    tokens?: number;
    apiCalls?: number;
  };
}

export interface CostMetrics {
  date: string;
  agentId?: string;
  projectId?: string;
  cost: number;
  currency: string;
  breakdown?: {
    model: string;
    tokens: number;
    cost: number;
  }[];
}

export class MetricsService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    return createProjectDatabase(workspacePath);
  }

  /**
   * Record agent execution metrics
   */
  async recordAgentMetrics(
    workspacePath: string,
    agentId: string,
    taskId: string,
    metrics: {
      startTime: Date;
      endTime: Date;
      success: boolean;
      resourceUsage?: {
        tokens?: number;
        apiCalls?: number;
      };
    }
  ): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const metricsRepo = new MetricsRepository(dbManager);
      const duration = metrics.endTime.getTime() - metrics.startTime.getTime();

      // Record task metrics
      await metricsRepo.recordTaskMetrics({
        taskId,
        agentId,
        duration,
        success: metrics.success,
        resourceUsage: metrics.resourceUsage,
      });

      // Update agent metrics
      await metricsRepo.updateAgentMetrics(agentId, {
        totalTasks: 1,
        completedTasks: metrics.success ? 1 : 0,
        failedTasks: metrics.success ? 0 : 1,
        totalDuration: duration,
      });

      logger.info(`✅ Recorded metrics for agent ${agentId}, task ${taskId}`);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get agent performance metrics
   */
  async getAgentMetrics(
    workspacePath: string,
    agentId: string,
    timeRange?: { start: Date; end: Date }
  ): Promise<AgentMetrics | null> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const metricsRepo = new MetricsRepository(dbManager);
      return await metricsRepo.getAgentMetrics(agentId, timeRange);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get task metrics
   */
  async getTaskMetrics(
    workspacePath: string,
    taskId: string
  ): Promise<TaskMetrics | null> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const metricsRepo = new MetricsRepository(dbManager);
      return await metricsRepo.getTaskMetrics(taskId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Record cost metrics
   */
  async recordCostMetrics(
    workspacePath: string,
    cost: CostMetrics
  ): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const metricsRepo = new MetricsRepository(dbManager);
      await metricsRepo.recordCostMetrics(cost);
      logger.info(`✅ Recorded cost metrics: ${cost.cost} ${cost.currency}`);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get cost metrics
   */
  async getCostMetrics(
    workspacePath: string,
    timeRange?: { start: Date; end: Date },
    agentId?: string,
    projectId?: string
  ): Promise<CostMetrics[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const metricsRepo = new MetricsRepository(dbManager);
      return await metricsRepo.getCostMetrics(timeRange, agentId, projectId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get dashboard metrics
   */
  async getDashboardMetrics(workspacePath: string): Promise<{
    totalTasks: number;
    completedTasks: number;
    failedTasks: number;
    averageCompletionTime: number;
    totalCost: number;
    topAgents: Array<{ agentId: string; successRate: number }>;
  }> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const metricsRepo = new MetricsRepository(dbManager);
      return await metricsRepo.getDashboardMetrics();
    } finally {
      dbManager.close();
    }
  }
}

export const metricsService = new MetricsService();
