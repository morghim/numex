/**
 * MCP Prompt Enhancement Utilities
 * Utilities for enhancing agent prompts with MCP todo server instructions
 */

import { Todo } from '../database/repositories/todo.repository.js';
import { countTokens } from './token-budget.js';

/** Sentinel substring used to detect that MCP todo instructions are already present. */
const MCP_TODO_SENTINEL = 'MCP Todo Server Integration';

export interface MCPTodoInstructionOptions {
  workspacePath?: string;
  taskId?: string;
}

/**
 * Get MCP todo instructions for agent
 */
export function getMCPTodoInstructions(options?: MCPTodoInstructionOptions): string {
  const guidance: string[] = [];

  if (options?.workspacePath) {
    guidance.push(
      `- For all todo MCP tool calls, pass \`workspace_path\`: \`${options.workspacePath}\`.`
    );
  }

  if (options?.taskId) {
    guidance.push(
      `- When you need the current shared todo list, use \`listId\`: \`${options.taskId}\` (Numex maps list IDs to task IDs).`
    );
  }

  return `
## MCP Todo Server Integration

You have access to a todo management system via the MCP server named "todo". Use it to manage todos for this task.

### Available MCP Todo Operations:

1. **List todos**: Use the MCP todo server to list all todos for the current task
2. **Create todos**: Create new todos as you identify work items
3. **Update todo status**: Mark todos as completed, in progress, or blocked
4. **Delete todos**: Remove todos that are no longer needed
5. **Search todos**: Find specific todos by keywords

### Todo Status Values:
- \`pending\`: Todo not yet started
- \`in_progress\`: Todo currently being worked on
- \`completed\`: Todo finished
- \`blocked\`: Todo cannot proceed due to dependencies or issues

### Best Practices:
- Check existing todos before starting work
- Update todo status as you work on items
- Mark todos as completed when finished
- Create new todos for any additional work discovered
- Mark todos as blocked if dependencies prevent progress
${guidance.length > 0 ? `\n### Workspace Routing:\n${guidance.join('\n')}\n` : ''}

### Example Usage:
- List todos: Use MCP todo server to get current todos
- Update status: Mark the current todo as "in_progress" when starting
- Complete: Mark todos as "completed" when done
- Create: Add new todos for discovered work items
`;
}

/**
 * Get todo summary for context
 */
export function getTodoSummary(todos: Todo[]): string {
  if (todos.length === 0) {
    return 'No todos available.';
  }

  const byStatus = {
    pending: todos.filter((t) => t.status === 'pending'),
    in_progress: todos.filter((t) => t.status === 'in_progress'),
    completed: todos.filter((t) => t.status === 'completed'),
    blocked: todos.filter((t) => t.status === 'blocked'),
  };

  const parts: string[] = [];

  if (byStatus.in_progress.length > 0) {
    parts.push(`\n**In Progress (${byStatus.in_progress.length}):**`);
    byStatus.in_progress.forEach((todo) => {
      parts.push(`- [IN PROGRESS] ${todo.title} (Priority: ${todo.priority})`);
    });
  }

  if (byStatus.pending.length > 0) {
    parts.push(`\n**Pending (${byStatus.pending.length}):**`);
    byStatus.pending.forEach((todo) => {
      parts.push(`- [PENDING] ${todo.title} (Priority: ${todo.priority})`);
    });
  }

  if (byStatus.blocked.length > 0) {
    parts.push(`\n**Blocked (${byStatus.blocked.length}):**`);
    byStatus.blocked.forEach((todo) => {
      parts.push(`- [BLOCKED] ${todo.title}`);
    });
  }

  if (byStatus.completed.length > 0) {
    parts.push(`\n**Completed (${byStatus.completed.length}):**`);
    byStatus.completed.forEach((todo) => {
      parts.push(`- [COMPLETED] ${todo.title}`);
    });
  }

  return `## Current Todos\n${parts.join('\n')}\n\nTotal: ${todos.length} todos (${byStatus.completed.length} completed, ${byStatus.pending.length} pending, ${byStatus.in_progress.length} in progress, ${byStatus.blocked.length} blocked)`;
}

export interface EnhancePromptWithMCPTodoOptions {
  /** When true (e.g. resuming a session), skip long static MCP instructions to save tokens. */
  resumingSession?: boolean;
  /** Workspace path to use for todo MCP calls. */
  workspacePath?: string;
  /** Shared todo list ID / taskId when one already exists. */
  taskId?: string;
}

/**
 * Enhance prompt with MCP todo instructions.
 * Skips injecting static MCP instructions when already present in the prompt
 * or when resumingSession is true (session already has instructions).
 */
export function enhancePromptWithMCPTodo(
  basePrompt: string,
  todos?: Todo[],
  options?: EnhancePromptWithMCPTodoOptions
): string {
  const alreadyHasMCPInstructions = basePrompt.includes(MCP_TODO_SENTINEL);
  const skipStatic = options?.resumingSession === true || alreadyHasMCPInstructions;

  const parts: string[] = [basePrompt];

  if (!skipStatic) {
    parts.push(getMCPTodoInstructions(options));
  }

  // Add todo summary if todos provided (always useful for context)
  if (todos && todos.length > 0) {
    parts.push(getTodoSummary(todos));
    parts.push(
      '\n**Current Focus**: Work on the todos listed above. Use the MCP todo server to update their status as you progress.'
    );
    if (options?.taskId) {
      parts.push(`\n**Shared Todo List ID**: \`${options.taskId}\``);
    }
  } else if (!skipStatic) {
    parts.push(
      '\n**Note**: No todos are currently available. You can create new todos using the MCP todo server as you identify work items.'
    );
  }

  return parts.join('\n\n');
}

/**
 * Returns the token count of the final enhanced prompt.
 * Useful for observability / budget enforcement at call sites.
 */
export function countPromptTokens(prompt: string): number {
  return countTokens(prompt);
}
