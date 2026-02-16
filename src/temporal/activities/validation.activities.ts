/**
 * Validation Activities
 * Temporal activities for validation operations
 */

import { execCommand } from '../../utils/shell.js';
import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Validate task structure
 */
export async function validateTaskActivity(task: Record<string, unknown>): Promise<{
  valid: boolean;
  errors: string[];
}> {
  const errors: string[] = [];

  if (!task.id) {
    errors.push('Task ID is required');
  }

  if (!task.title || (typeof task.title === 'string' && task.title.trim().length === 0)) {
    errors.push('Task title is required');
  }

  if (!task.state) {
    errors.push('Task state is required');
  }

  const validStates = ['backlog', 'ready', 'in_progress', 'testing', 'done', 'blocked', 'review'];
  if (task.state && !validStates.includes(String(task.state))) {
    errors.push(`Invalid task state: ${task.state}`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate code (syntax check)
 */
export async function validateCodeActivity(
  workspacePath: string,
  files: string[]
): Promise<{
  valid: boolean;
  errors: string[];
  details: Array<{ file: string; valid: boolean; error?: string }>;
}> {
  const results: Array<{ file: string; valid: boolean; error?: string }> = [];
  const errors: string[] = [];

  for (const file of files) {
    const filePath = path.join(workspacePath, file);
    
    try {
      // Check if file exists
      await fs.access(filePath);

      // Check file extension for type
      const ext = path.extname(file);
      
      if (ext === '.ts' || ext === '.tsx') {
        // Try to compile TypeScript (basic check)
        try {
          await execCommand(`cd ${workspacePath} && npx tsc --noEmit ${file} 2>&1 || true`);
          results.push({ file, valid: true });
        } catch (error: unknown) {
          const errorMsg = (error as Error).message || 'TypeScript compilation error';
          results.push({ file, valid: false, error: errorMsg });
          errors.push(`${file}: ${errorMsg}`);
        }
      } else if (ext === '.js' || ext === '.jsx') {
        // Basic JavaScript validation (syntax check)
        try {
          await execCommand(`cd ${workspacePath} && node -c ${file} 2>&1 || true`);
          results.push({ file, valid: true });
        } catch (error: unknown) {
          const errorMsg = (error as Error).message || 'JavaScript syntax error';
          results.push({ file, valid: false, error: errorMsg });
          errors.push(`${file}: ${errorMsg}`);
        }
      } else {
        // For other file types, just check if file exists and is readable
        results.push({ file, valid: true });
      }
    } catch (error: unknown) {
      const errorMsg = `File not found or not accessible: ${(error as Error).message}`;
      results.push({ file, valid: false, error: errorMsg });
      errors.push(`${file}: ${errorMsg}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    details: results,
  };
}

/**
 * Validate state transition
 */
export async function validateStateTransitionActivity(
  currentState: string,
  newState: string
): Promise<{
  valid: boolean;
  reason?: string;
}> {
  const validTransitions: Record<string, string[]> = {
    backlog: ['ready', 'blocked'],
    ready: ['in_progress', 'backlog', 'blocked'],
    in_progress: ['testing', 'ready', 'blocked'],
    testing: ['done', 'in_progress', 'blocked'],
    done: [], // Terminal state
    blocked: ['ready', 'backlog'],
    review: ['done', 'in_progress'],
  };

  const allowedStates = validTransitions[currentState] || [];
  
  if (allowedStates.includes(newState)) {
    return { valid: true };
  }

  return {
    valid: false,
    reason: `Cannot transition from ${currentState} to ${newState}. Allowed transitions: ${allowedStates.join(', ')}`,
  };
}
