/**
 * Error Tracking Activities
 * Temporal activities for error tracking and prevention
 */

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
    errorContext?: Record<string, any>;
    resolution?: string;
  }
): Promise<void> {
  console.log('📝 [Activity] Tracking error');
  console.log(`   Agent ID: ${error.agentId}`);
  console.log(`   Error Type: ${error.errorType}`);
  console.log(`   Task ID: ${error.taskId || 'N/A'}`);

  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    await errorTrackingService.trackError(actualWorkspacePath, error);
    console.log('✅ [Activity] Error tracked successfully');
  } catch (error: any) {
    console.error('❌ [Activity] Failed to track error');
    console.error(`   Error: ${error.message}`);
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
  console.log('🛡️ [Activity] Getting prevention context');
  console.log(`   Agent ID: ${agentId}`);
  console.log(`   Task Context: ${taskContext ? 'provided' : 'none'}`);

  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const context = await errorTrackingService.getPreventionContext(
      actualWorkspacePath,
      agentId,
      taskContext
    );

    if (context) {
      console.log('✅ [Activity] Prevention context loaded');
      console.log(`   Context length: ${context.length} characters`);
    } else {
      console.log('ℹ️ [Activity] No prevention context available (no previous errors)');
    }

    return context;
  } catch (error: any) {
    console.error('❌ [Activity] Failed to get prevention context');
    console.error(`   Error: ${error.message}`);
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
): Promise<any[]> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await errorTrackingService.getErrorsByAgent(
      actualWorkspacePath,
      agentId,
      errorType
    );
  } catch (error: any) {
    console.error('Failed to get agent errors:', error.message);
    return [];
  }
}

/**
 * Get error patterns for an agent
 */
export async function getErrorPatternsActivity(
  workspacePath: string,
  agentId: string
): Promise<any[]> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await errorTrackingService.getErrorPatterns(actualWorkspacePath, agentId);
  } catch (error: any) {
    console.error('Failed to get error patterns:', error.message);
    return [];
  }
}
