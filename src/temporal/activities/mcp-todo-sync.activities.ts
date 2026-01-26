/**
 * MCP Todo Sync Activities
 * Temporal activities for syncing MCP todo operations
 */

import { mcpTodoSyncService, MCPTodoOperation, MCPTodoSyncResult } from '../../services/mcp-todo-sync.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Sync MCP todo operation to database
 */
export async function syncMCPTodoOperationActivity(
  workspacePath: string,
  operation: MCPTodoOperation
): Promise<MCPTodoSyncResult> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await mcpTodoSyncService.syncMCPOperation(actualWorkspacePath, operation);
  } catch (error: any) {
    return {
      success: false,
      error: `Failed to sync MCP operation: ${error.message}`,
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
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const todos = await mcpTodoSyncService.getTodosForTask(actualWorkspacePath, taskId, status);
    return todos.map((todo) => ({
      id: todo.id,
      title: todo.title,
      status: todo.status,
      priority: todo.priority,
    }));
  } catch (error: any) {
    throw new Error(`Failed to get todos for MCP: ${error.message}`);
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
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const lastCheck = new Date(lastCheckTime);
    const todos = await mcpTodoSyncService.checkForMCPUpdates(
      actualWorkspacePath,
      taskId,
      lastCheck
    );
    return todos.map((todo) => ({
      id: todo.id,
      title: todo.title,
      status: todo.status,
      updatedAt: todo.updatedAt.toISOString(),
    }));
  } catch (error: any) {
    throw new Error(`Failed to check MCP updates: ${error.message}`);
  }
}
