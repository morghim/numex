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
    
    console.log('🔄 [MCP Todo Sync] Starting sync operation', {
      operation: operation.operation,
      taskId: operation.taskId,
      todoId: operation.todoId,
      inputWorkspacePath: workspacePath,
      resolvedWorkspacePath: resolvedPath,
      operationDetails: {
        title: operation.title,
        description: operation.description,
        status: operation.status,
        priority: operation.priority,
      },
    });

    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const taskRepo = new TaskRepository(dbManager);

      // Get task to ensure it exists and get project ID
      const task = taskRepo.getById(operation.taskId);
      if (!task) {
        console.error('❌ [MCP Todo Sync] Task not found', {
          taskId: operation.taskId,
          workspacePath: resolvedPath,
        });
        return {
          success: false,
          error: `Task not found: ${operation.taskId}`,
        };
      }

      console.log('✅ [MCP Todo Sync] Task found', {
        taskId: task.id,
        taskWorkspacePath: task.workspacePath,
        projectId: task.projectId,
        assignedAgent: task.assignedAgent,
        resolvedWorkspacePath: resolvedPath,
        workspacePathMatch: task.workspacePath === resolvedPath,
      });

      switch (operation.operation) {
        case 'create':
          if (!operation.title) {
            console.error('❌ [MCP Todo Sync] Create failed: title required', {
              taskId: operation.taskId,
              workspacePath: resolvedPath,
            });
            return {
              success: false,
              error: 'Title is required for create operation',
            };
          }
          
          {
          const todoWorkspacePath = task.workspacePath || resolvedPath;
          console.log('📝 [MCP Todo Sync] Creating todo', {
            taskId: operation.taskId,
            title: operation.title,
            description: operation.description,
            status: operation.status || 'pending',
            priority: operation.priority || 'medium',
            taskWorkspacePath: task.workspacePath,
            resolvedWorkspacePath: resolvedPath,
            finalWorkspacePath: todoWorkspacePath,
            workspacePathSource: task.workspacePath ? 'task' : 'resolved',
            assignedAgent: task.assignedAgent,
          });

          const newTodo = todoRepo.create({
            taskId: operation.taskId,
            projectId: task.projectId,
            title: operation.title,
            description: operation.description || null,
            status: operation.status || 'pending',
            priority: operation.priority || 'medium',
            workspacePath: todoWorkspacePath,
            assignedAgent: task.assignedAgent || null,
          });
          
          console.log('✅ [MCP Todo Sync] Todo created successfully', {
            todoId: newTodo.id,
            title: newTodo.title,
            status: newTodo.status,
            workspacePath: newTodo.workspacePath,
            taskId: newTodo.taskId,
          });
          
          return {
            success: true,
            todo: newTodo,
          };
          }

        case 'update':
          if (!operation.todoId) {
            console.error('❌ [MCP Todo Sync] Update failed: todoId required', {
              taskId: operation.taskId,
              workspacePath: resolvedPath,
            });
            return {
              success: false,
              error: 'Todo ID is required for update operation',
            };
          }
          
          {
          // Get existing todo to log workspace path
          const existingTodoForUpdate = todoRepo.getById(operation.todoId);
          console.log('📝 [MCP Todo Sync] Updating todo', {
            todoId: operation.todoId,
            taskId: operation.taskId,
            existingWorkspacePath: existingTodoForUpdate?.workspacePath,
            resolvedWorkspacePath: resolvedPath,
            updateFields: {
              title: operation.title,
              description: operation.description,
              status: operation.status,
              priority: operation.priority,
            },
            note: 'workspacePath is NOT updated in this operation',
          });

          const updateData: any = {};
          if (operation.title !== undefined) updateData.title = operation.title;
          if (operation.description !== undefined) updateData.description = operation.description;
          if (operation.status !== undefined) updateData.status = operation.status;
          if (operation.priority !== undefined) updateData.priority = operation.priority;

          const updatedTodo = todoRepo.update(operation.todoId, updateData);
          if (!updatedTodo) {
            console.error('❌ [MCP Todo Sync] Update failed: todo not found', {
              todoId: operation.todoId,
              workspacePath: resolvedPath,
            });
            return {
              success: false,
              error: `Todo not found: ${operation.todoId}`,
            };
          }
          
          console.log('✅ [MCP Todo Sync] Todo updated successfully', {
            todoId: updatedTodo.id,
            title: updatedTodo.title,
            status: updatedTodo.status,
            workspacePath: updatedTodo.workspacePath,
            workspacePathUnchanged: existingTodoForUpdate?.workspacePath === updatedTodo.workspacePath,
          });
          
          return {
            success: true,
            todo: updatedTodo,
          };
          }

        case 'complete':
          if (!operation.todoId) {
            console.error('❌ [MCP Todo Sync] Complete failed: todoId required', {
              taskId: operation.taskId,
              workspacePath: resolvedPath,
            });
            return {
              success: false,
              error: 'Todo ID is required for complete operation',
            };
          }
          
          {
          const existingTodoForComplete = todoRepo.getById(operation.todoId);
          console.log('✅ [MCP Todo Sync] Completing todo', {
            todoId: operation.todoId,
            taskId: operation.taskId,
            workspacePath: resolvedPath,
            existingWorkspacePath: existingTodoForComplete?.workspacePath,
            existingStatus: existingTodoForComplete?.status,
          });

          const completedTodo = todoRepo.update(operation.todoId, { status: 'completed' });
          if (!completedTodo) {
            console.error('❌ [MCP Todo Sync] Complete failed: todo not found', {
              todoId: operation.todoId,
              workspacePath: resolvedPath,
            });
            return {
              success: false,
              error: `Todo not found: ${operation.todoId}`,
            };
          }
          
          console.log('✅ [MCP Todo Sync] Todo completed successfully', {
            todoId: completedTodo.id,
            title: completedTodo.title,
            workspacePath: completedTodo.workspacePath,
          });
          
          return {
            success: true,
            todo: completedTodo,
          };
          }

        case 'delete':
          if (!operation.todoId) {
            console.error('❌ [MCP Todo Sync] Delete failed: todoId required', {
              taskId: operation.taskId,
              workspacePath: resolvedPath,
            });
            return {
              success: false,
              error: 'Todo ID is required for delete operation',
            };
          }
          
          {
          const existingTodo = todoRepo.getById(operation.todoId);
          if (!existingTodo) {
            console.error('❌ [MCP Todo Sync] Delete failed: todo not found', {
              todoId: operation.todoId,
              workspacePath: resolvedPath,
            });
            return {
              success: false,
              error: `Todo not found: ${operation.todoId}`,
            };
          }
          
          console.log('🗑️  [MCP Todo Sync] Deleting todo', {
            todoId: operation.todoId,
            taskId: operation.taskId,
            title: existingTodo.title,
            workspacePath: existingTodo.workspacePath,
            resolvedWorkspacePath: resolvedPath,
          });
          
          todoRepo.delete(operation.todoId);
          
          console.log('✅ [MCP Todo Sync] Todo deleted successfully', {
            todoId: operation.todoId,
          });
          
          return {
            success: true,
            todo: existingTodo,
          };
          }

        default:
          console.error('❌ [MCP Todo Sync] Unknown operation', {
            operation: operation.operation,
            taskId: operation.taskId,
            workspacePath: resolvedPath,
          });
          return {
            success: false,
            error: `Unknown operation: ${operation.operation}`,
          };
      }
    } catch (error: any) {
      console.error('❌ [MCP Todo Sync] Sync operation failed with error', {
        operation: operation.operation,
        taskId: operation.taskId,
        todoId: operation.todoId,
        workspacePath: resolvedPath,
        error: error.message,
        stack: error.stack,
      });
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
    
    console.log('📖 [MCP Todo Sync] Getting todos for task', {
      taskId,
      status,
      inputWorkspacePath: workspacePath,
      resolvedWorkspacePath: resolvedPath,
    });

    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const todos = todoRepo.getByTaskId(taskId, status);
      
      console.log('✅ [MCP Todo Sync] Retrieved todos', {
        taskId,
        status,
        count: todos.length,
        workspacePath: resolvedPath,
        todos: todos.map(t => ({
          id: t.id,
          title: t.title,
          status: t.status,
          workspacePath: t.workspacePath,
        })),
      });
      
      return todos;
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      // Handle missing table gracefully
      if (errorMessage.includes('no such table: todos')) {
        console.warn(`⚠️  [MCP Todo Sync] Todos table does not exist for workspace ${resolvedPath}, returning empty array`, {
          taskId,
          workspacePath: resolvedPath,
        });
        return [];
      }
      console.error('❌ [MCP Todo Sync] Failed to get todos', {
        taskId,
        workspacePath: resolvedPath,
        error: errorMessage,
      });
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
    
    console.log('📖 [MCP Todo Sync] Getting todo by ID', {
      todoId,
      inputWorkspacePath: workspacePath,
      resolvedWorkspacePath: resolvedPath,
    });

    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const todo = todoRepo.getById(todoId);
      
      if (todo) {
        console.log('✅ [MCP Todo Sync] Retrieved todo', {
          todoId: todo.id,
          title: todo.title,
          status: todo.status,
          workspacePath: todo.workspacePath,
          resolvedWorkspacePath: resolvedPath,
          workspacePathMatch: todo.workspacePath === resolvedPath,
        });
      } else {
        console.log('⚠️  [MCP Todo Sync] Todo not found', {
          todoId,
          workspacePath: resolvedPath,
        });
      }
      
      return todo;
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      // Handle missing table gracefully
      if (errorMessage.includes('no such table: todos')) {
        console.warn(`⚠️  [MCP Todo Sync] Todos table does not exist for workspace ${resolvedPath}, returning null`, {
          todoId,
        });
        return null;
      }
      console.error('❌ [MCP Todo Sync] Failed to get todo', {
        todoId,
        workspacePath: resolvedPath,
        error: errorMessage,
      });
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
    
    console.log('🔍 [MCP Todo Sync] Checking for MCP updates', {
      taskId,
      lastCheckTime: lastCheckTime.toISOString(),
      inputWorkspacePath: workspacePath,
      resolvedWorkspacePath: resolvedPath,
    });

    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const todos = todoRepo.getByTaskId(taskId);
      
      // Return todos that were updated after last check
      // In a real implementation, you might track MCP updates separately
      const updatedTodos = todos.filter((todo) => todo.updatedAt > lastCheckTime);
      
      console.log('✅ [MCP Todo Sync] MCP update check completed', {
        taskId,
        totalTodos: todos.length,
        updatedCount: updatedTodos.length,
        workspacePath: resolvedPath,
        updatedTodos: updatedTodos.map(t => ({
          id: t.id,
          title: t.title,
          status: t.status,
          workspacePath: t.workspacePath,
          updatedAt: t.updatedAt.toISOString(),
        })),
      });
      
      return updatedTodos;
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      // Handle missing table gracefully
      if (errorMessage.includes('no such table: todos')) {
        console.warn(`⚠️  [MCP Todo Sync] Todos table does not exist for workspace ${resolvedPath}, returning empty array`, {
          taskId,
        });
        return [];
      }
      console.error('❌ [MCP Todo Sync] Failed to check for MCP updates', {
        taskId,
        workspacePath: resolvedPath,
        error: errorMessage,
      });
      throw error;
    } finally {
      dbManager.close();
    }
  }
}

export const mcpTodoSyncService = new MCPTodoSyncService();
