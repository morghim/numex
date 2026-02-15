/**
 * MCP Todo Sync Activities
 * Temporal activities for syncing MCP todo operations
 */

import { logger } from '../../utils/logger.js';
import { mcpTodoSyncService, MCPTodoOperation, MCPTodoSyncResult } from '../../services/mcp-todo-sync.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Sync MCP todo operation to database
 */
export async function syncMCPTodoOperationActivity(
  workspacePath: string,
  operation: MCPTodoOperation
): Promise<MCPTodoSyncResult> {
  logger.info('🔄 [MCP Todo Sync Activity] syncMCPTodoOperationActivity called', {
    inputWorkspacePath: workspacePath,
    operation: operation.operation,
    taskId: operation.taskId,
    todoId: operation.todoId,
  });

  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    logger.info('📍 [MCP Todo Sync Activity] Workspace path mapped', {
      inputWorkspacePath: workspacePath,
      mappedWorkspacePath: actualWorkspacePath,
      pathChanged: workspacePath !== actualWorkspacePath,
    });

    const result = await mcpTodoSyncService.syncMCPOperation(actualWorkspacePath, operation);
    
    logger.info('✅ [MCP Todo Sync Activity] Sync operation completed', {
      success: result.success,
      operation: operation.operation,
      taskId: operation.taskId,
      todoId: result.todo?.id,
      workspacePath: actualWorkspacePath,
      error: result.error,
    });

    return result;
  } catch (error: unknown) {
    logger.error('❌ [MCP Todo Sync Activity] Sync operation failed', {
      operation: operation.operation,
      taskId: operation.taskId,
      workspacePath,
      error: (error as Error).message,
      stack: (error as Error).stack,
    });
    return {
      success: false,
      error: `Failed to sync MCP operation: ${(error as Error).message}`,
    };
  }
}

/**
 * Get todos for task (for MCP server)
 */
export async function getTodosForMCPActivity(
  workspacePath: string,
  taskId: string,
  status?: 'pending' | 'in_progress' | 'completed' | 'blocked'
): Promise<Array<{ id: string; title: string; status: string; priority: string }>> {
  logger.info('📖 [MCP Todo Sync Activity] getTodosForMCPActivity called', {
    inputWorkspacePath: workspacePath,
    taskId,
    status,
  });

  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    logger.info('📍 [MCP Todo Sync Activity] Workspace path mapped', {
      inputWorkspacePath: workspacePath,
      mappedWorkspacePath: actualWorkspacePath,
      pathChanged: workspacePath !== actualWorkspacePath,
    });

    const todos = await mcpTodoSyncService.getTodosForTask(actualWorkspacePath, taskId, status);
    
    const mappedTodos = todos.map((todo) => ({
      id: todo.id,
      title: todo.title,
      status: todo.status,
      priority: todo.priority,
    }));

    logger.info('✅ [MCP Todo Sync Activity] Todos retrieved for MCP', {
      taskId,
      status,
      count: mappedTodos.length,
      workspacePath: actualWorkspacePath,
    });

    return mappedTodos;
  } catch (error: unknown) {
    logger.error('❌ [MCP Todo Sync Activity] Failed to get todos for MCP', {
      taskId,
      workspacePath,
      error: (error as Error).message,
      stack: (error as Error).stack,
    });
    throw new Error(`Failed to get todos for MCP: ${(error as Error).message}`);
  }
}

/**
 * Check for MCP updates since last check
 */
export async function checkMCPUpdatesActivity(
  workspacePath: string,
  taskId: string,
  lastCheckTime: string // ISO date string
): Promise<Array<{ id: string; title: string; status: string; updatedAt: string }>> {
  logger.info('🔍 [MCP Todo Sync Activity] checkMCPUpdatesActivity called', {
    inputWorkspacePath: workspacePath,
    taskId,
    lastCheckTime,
  });

  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    logger.info('📍 [MCP Todo Sync Activity] Workspace path mapped', {
      inputWorkspacePath: workspacePath,
      mappedWorkspacePath: actualWorkspacePath,
      pathChanged: workspacePath !== actualWorkspacePath,
    });

    const lastCheck = new Date(lastCheckTime);
    const todos = await mcpTodoSyncService.checkForMCPUpdates(
      actualWorkspacePath,
      taskId,
      lastCheck
    );
    
    const mappedTodos = todos.map((todo) => ({
      id: todo.id,
      title: todo.title,
      status: todo.status,
      updatedAt: todo.updatedAt.toISOString(),
    }));

    logger.info('✅ [MCP Todo Sync Activity] MCP updates check completed', {
      taskId,
      count: mappedTodos.length,
      workspacePath: actualWorkspacePath,
      lastCheckTime,
    });

    return mappedTodos;
  } catch (error: unknown) {
    logger.error('❌ [MCP Todo Sync Activity] Failed to check MCP updates', {
      taskId,
      workspacePath,
      lastCheckTime,
      error: (error as Error).message,
      stack: (error as Error).stack,
    });
    throw new Error(`Failed to check MCP updates: ${(error as Error).message}`);
  }
}
