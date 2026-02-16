/**
 * Todo Verification Activities
 * Activities to verify todo completion before marking as done
 */

import { createProjectDatabase } from '../../database/db.js';
import { TodoRepository } from '../../database/repositories/todo.repository.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';
import * as path from 'path';

export interface TodoVerificationResult {
  isCompleted: boolean;
  reason?: string;
  verifiedBy?: 'mcp' | 'agent_response' | 'manual';
}

/**
 * Verify if a todo is actually completed
 * Checks multiple sources to ensure completion
 */
export async function verifyTodoCompletionActivity(
  workspacePath: string,
  todoId: string,
  agentResponse?: string
): Promise<TodoVerificationResult> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const resolvedPath = path.resolve(actualWorkspacePath);
    const dbManager = createProjectDatabase(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const todo = todoRepo.getById(todoId);
      
      if (!todo) {
        return {
          isCompleted: false,
          reason: 'Todo not found',
        };
      }

      // Check 1: If todo is already marked as completed in database, verify it
      if (todo.status === 'completed') {
        return {
          isCompleted: true,
          verifiedBy: 'mcp',
          reason: 'Todo already marked as completed',
        };
      }

      // Check 2: Look for completion indicators in agent response
      if (agentResponse) {
        const completionIndicators = [
          'completed',
          'done',
          'finished',
          'implemented',
          'created',
          'added',
          'fixed',
        ];
        
        const responseLower = agentResponse.toLowerCase();
        const hasCompletionIndicator = completionIndicators.some((indicator) =>
          responseLower.includes(indicator)
        );

        // Check if response mentions the todo title
        const mentionsTodo = todo.title
          .toLowerCase()
          .split(' ')
          .some((word) => word.length > 3 && responseLower.includes(word));

        if (hasCompletionIndicator && mentionsTodo) {
          return {
            isCompleted: true,
            verifiedBy: 'agent_response',
            reason: 'Agent response indicates completion',
          };
        }
      }

      // Check 3: If todo is in_progress but agent finished, assume it needs manual verification
      if (todo.status === 'in_progress') {
        return {
          isCompleted: false,
          reason: 'Todo is in progress but completion not verified',
        };
      }

      return {
        isCompleted: false,
        reason: 'No completion verification found',
      };
  } catch (error: unknown) {
      return {
        isCompleted: false,
        reason: `Verification error: ${(error as Error).message}`,
      };
    } finally {
      dbManager.close();
    }
  } catch (error: unknown) {
    return {
      isCompleted: false,
      reason: `Verification error: ${(error as Error).message}`,
    };
  }
}

/**
 * Get todo by ID for verification
 */
export async function getTodoByIdActivity(
  workspacePath: string,
  todoId: string
): Promise<{ id: string; title: string; status: string; priority: string } | null> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const resolvedPath = path.resolve(actualWorkspacePath);
    const dbManager = createProjectDatabase(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const todo = todoRepo.getById(todoId);
      
      if (!todo) {
        return null;
      }

      return {
        id: todo.id,
        title: todo.title,
        status: todo.status,
        priority: todo.priority,
      };
    } finally {
      dbManager.close();
    }
  } catch (error: unknown) {
    throw new Error(`Failed to get todo: ${(error as Error).message}`);
  }
}
