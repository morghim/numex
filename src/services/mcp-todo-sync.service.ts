/**
 * MCP Todo Sync Service
 * Provides bidirectional sync between MCP todo operations and database
 * 
 * Note: This service acts as a bridge. The actual MCP server implementation
 * should call these methods when MCP todo operations occur.
 */

import path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { TodoRepository, Todo, TodoStatus, TodoPriority } from '../database/repositories/todo.repository.js';
import { TaskRepository } from '../database/repositories/task.repository.js';

export interface MCPTodoOperation {
  operation: 'create' | 'update' | 'delete' | 'complete';
  todoId?: string;
  taskId: string;
  title?: string;
  description?: string;
  status?: TodoStatus;
  priority?: TodoPriority;
}

export interface MCPTodoSyncResult {
  success: boolean;
  todo?: Todo;
  error?: string;
}

export class MCPTodoSyncService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    const resolvedPath = path.resolve(workspacePath);
    return createProjectDatabase(resolvedPath);
  }

  /**
   * Sync MCP todo operation to database
   * Called when an MCP todo operation occurs
   */
  async syncMCPOperation(
    workspacePath: string,
    operation: MCPTodoOperation
  ): Promise<MCPTodoSyncResult> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const taskRepo = new TaskRepository(dbManager);

      // Get task to ensure it exists and get project ID
      const task = taskRepo.getById(operation.taskId);
      if (!task) {
        return {
          success: false,
          error: `Task not found: ${operation.taskId}`,
        };
      }

      switch (operation.operation) {
        case 'create':
          if (!operation.title) {
            return {
              success: false,
              error: 'Title is required for create operation',
            };
          }
          const newTodo = todoRepo.create({
            taskId: operation.taskId,
            projectId: task.projectId,
            title: operation.title,
            description: operation.description || null,
            status: operation.status || 'pending',
            priority: operation.priority || 'medium',
            workspacePath: task.workspacePath || resolvedPath,
            assignedAgent: task.assignedAgent || null,
          });
          return {
            success: true,
            todo: newTodo,
          };

        case 'update':
          if (!operation.todoId) {
            return {
              success: false,
              error: 'Todo ID is required for update operation',
            };
          }
          const updateData: any = {};
          if (operation.title !== undefined) updateData.title = operation.title;
          if (operation.description !== undefined) updateData.description = operation.description;
          if (operation.status !== undefined) updateData.status = operation.status;
          if (operation.priority !== undefined) updateData.priority = operation.priority;

          const updatedTodo = todoRepo.update(operation.todoId, updateData);
          if (!updatedTodo) {
            return {
              success: false,
              error: `Todo not found: ${operation.todoId}`,
            };
          }
          return {
            success: true,
            todo: updatedTodo,
          };

        case 'complete':
          if (!operation.todoId) {
            return {
              success: false,
              error: 'Todo ID is required for complete operation',
            };
          }
          const completedTodo = todoRepo.update(operation.todoId, { status: 'completed' });
          if (!completedTodo) {
            return {
              success: false,
              error: `Todo not found: ${operation.todoId}`,
            };
          }
          return {
            success: true,
            todo: completedTodo,
          };

        case 'delete':
          if (!operation.todoId) {
            return {
              success: false,
              error: 'Todo ID is required for delete operation',
            };
          }
          const existingTodo = todoRepo.getById(operation.todoId);
          if (!existingTodo) {
            return {
              success: false,
              error: `Todo not found: ${operation.todoId}`,
            };
          }
          todoRepo.delete(operation.todoId);
          return {
            success: true,
            todo: existingTodo,
          };

        default:
          return {
            success: false,
            error: `Unknown operation: ${operation.operation}`,
          };
      }
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Unknown error',
      };
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get todos for a task (for MCP server to read)
   */
  async getTodosForTask(
    workspacePath: string,
    taskId: string,
    status?: TodoStatus
  ): Promise<Todo[]> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.getByTaskId(taskId, status);
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      // Handle missing table gracefully
      if (errorMessage.includes('no such table: todos')) {
        console.warn(`⚠️  Todos table does not exist for workspace ${resolvedPath}, returning empty array`);
        return [];
      }
      throw error;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get a single todo by ID (for MCP server to read)
   */
  async getTodoById(workspacePath: string, todoId: string): Promise<Todo | null> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.getById(todoId);
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      // Handle missing table gracefully
      if (errorMessage.includes('no such table: todos')) {
        console.warn(`⚠️  Todos table does not exist for workspace ${resolvedPath}, returning null`);
        return null;
      }
      throw error;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Check for todos that were updated via MCP and sync them
   * This can be called periodically to check for MCP-initiated changes
   * 
   * Note: This is a placeholder. In a real implementation, the MCP server
   * would call syncMCPOperation directly when operations occur.
   */
  async checkForMCPUpdates(
    workspacePath: string,
    taskId: string,
    lastCheckTime: Date
  ): Promise<Todo[]> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const todos = todoRepo.getByTaskId(taskId);
      
      // Return todos that were updated after last check
      // In a real implementation, you might track MCP updates separately
      return todos.filter((todo) => todo.updatedAt > lastCheckTime);
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      // Handle missing table gracefully
      if (errorMessage.includes('no such table: todos')) {
        console.warn(`⚠️  Todos table does not exist for workspace ${resolvedPath}, returning empty array`);
        return [];
      }
      throw error;
    } finally {
      dbManager.close();
    }
  }
}

export const mcpTodoSyncService = new MCPTodoSyncService();
