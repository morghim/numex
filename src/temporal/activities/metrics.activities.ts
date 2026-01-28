/**
 * Metrics Activities
 * Temporal activities for recording metrics
 */

import { metricsService } from '../../services/metrics.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Record agent execution metrics
 */
export async function recordAgentMetricsActivity(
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
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    await metricsService.recordAgentMetrics(
      actualWorkspacePath,
      agentId,
      taskId,
      metrics
    );
    console.log(`✅ [Metrics Activity] Recorded metrics for agent ${agentId}, task ${taskId}`);
  } catch (error: any) {
    console.error(`❌ [Metrics Activity] Failed to record metrics:`, error.message);
    // Don't throw - metrics recording failure shouldn't break workflows
  }
}

/**
 * Record cost metrics
 */
export async function recordCostMetricsActivity(
  workspacePath: string,
  cost: {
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
): Promise<void> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    await metricsService.recordCostMetrics(actualWorkspacePath, cost);
    console.log(`✅ [Metrics Activity] Recorded cost metrics: ${cost.cost} ${cost.currency}`);
  } catch (error: any) {
    console.error(`❌ [Metrics Activity] Failed to record cost metrics:`, error.message);
    // Don't throw - metrics recording failure shouldn't break workflows
  }
}
