/**
 * Error Tracking Activities
 * Temporal activities for error tracking and prevention
 */

import { logger } from '../../utils/logger.js';
import { errorTrackingService } from '../../services/error-tracking.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Track an error that occurred
 */
export async function trackErrorActivity(
  workspacePath: string,
  error: {
    agentId: string;
    taskId?: string | null;
    errorType: string;
    errorMessage: string;
    errorContext?: Record<string, unknown>;
    resolution?: string;
  }
): Promise<void> {
  logger.info('📝 [Activity] Tracking error');
  logger.info(`   Agent ID: ${error.agentId}`);
  logger.info(`   Error Type: ${error.errorType}`);
  logger.info(`   Task ID: ${error.taskId || 'N/A'}`);

  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    await errorTrackingService.trackError(actualWorkspacePath, error);
    logger.info('✅ [Activity] Error tracked successfully');
  } catch (error: unknown) {
    logger.error('❌ [Activity] Failed to track error');
    logger.error(`   Error: ${(error as Error).message}`);
    // Don't throw - error tracking shouldn't break the flow
  }
}

/**
 * Get prevention context for an agent
 */
export async function getPreventionContextActivity(
  workspacePath: string,
  agentId: string,
  taskContext?: {
    files?: string[];
    description?: string;
  }
): Promise<string> {
  logger.info('🛡️ [Activity] Getting prevention context');
  logger.info(`   Agent ID: ${agentId}`);
  logger.info(`   Task Context: ${taskContext ? 'provided' : 'none'}`);

  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const context = await errorTrackingService.getPreventionContext(
      actualWorkspacePath,
      agentId,
      taskContext
    );

    if (context) {
      logger.info('✅ [Activity] Prevention context loaded');
      logger.info(`   Context length: ${context.length} characters`);
    } else {
      logger.info('ℹ️ [Activity] No prevention context available (no previous errors)');
    }

    return context;
  } catch (error: unknown) {
    logger.error('❌ [Activity] Failed to get prevention context');
    logger.error(`   Error: ${(error as Error).message}`);
    return ''; // Return empty string on error
  }
}

/**
 * Get errors for an agent
 */
export async function getAgentErrorsActivity(
  workspacePath: string,
  agentId: string,
  errorType?: string
): Promise<unknown[]> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await errorTrackingService.getErrorsByAgent(
      actualWorkspacePath,
      agentId,
      errorType
    );
  } catch (error: unknown) {
    logger.error('Failed to get agent errors:', (error as Error).message);
    return [];
  }
}

/**
 * Get error patterns for an agent
 */
export async function getErrorPatternsActivity(
  workspacePath: string,
  agentId: string
): Promise<unknown[]> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await errorTrackingService.getErrorPatterns(actualWorkspacePath, agentId);
  } catch (error: unknown) {
    logger.error('Failed to get error patterns:', (error as Error).message);
    return [];
  }
}
