/**
 * Todo Service
 * Business logic for todo management
 */

import path from 'path';
import { createProjectDatabase } from '../database/db';
import {
  TodoRepository,
  CreateTodoInput,
  Todo,
  TodoStatus,
  TodoPriority,
} from '../database/repositories/todo.repository';
import { TaskRepository } from '../database/repositories/task.repository';

export interface ExtractedTodo {
  title: string;
  description?: string;
  priority?: TodoPriority;
}

export class TodoService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    const resolvedPath = path.resolve(workspacePath);
    return createProjectDatabase(resolvedPath);
  }

  /**
   * Extract todos from plan text
   * Parses markdown lists to extract todos
   */
  extractTodosFromPlan(planText: string): ExtractedTodo[] {
    const todos: ExtractedTodo[] = [];
    const lines = planText.split('\n');

    let currentSection = '';
    let inTodoList = false;
    let orderIndex = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // Detect section headers
      if (line.startsWith('##')) {
        currentSection = line.replace(/^##+\s*/, '').toLowerCase();
        inTodoList = false;
        continue;
      }

      // Detect todo list items (markdown lists with - or *)
      const listMatch = line.match(/^[-*]\s+(.+)$/);
      if (listMatch) {
        inTodoList = true;
        const content = listMatch[1].trim();

        // Skip empty items
        if (!content) continue;

        // Extract title and description
        const parts = content.split('\n');
        const title = parts[0].trim();
        const description = parts.slice(1).join('\n').trim() || undefined;

        // Determine priority based on keywords
        const priority = this.determinePriority(title, description, currentSection);

        todos.push({
          title,
          description,
          priority,
        });

        orderIndex++;
      } else if (line && !line.startsWith('#') && inTodoList) {
        // Continuation of previous todo description
        if (todos.length > 0) {
          const lastTodo = todos[todos.length - 1];
          if (lastTodo.description) {
            lastTodo.description += '\n' + line;
          } else {
            lastTodo.description = line;
          }
        }
      } else if (line && !line.match(/^[-*]\s/)) {
        // Non-list line breaks the todo list
        inTodoList = false;
      }
    }

    return todos;
  }

  /**
   * Determine priority based on keywords
   */
  determinePriority(
    title: string,
    description?: string,
    section?: string
  ): TodoPriority {
    const text = `${title} ${description || ''} ${section || ''}`.toLowerCase();

    // Critical priority keywords
    if (
      /\b(critical|urgent|blocking|blocker|must|required|essential)\b/.test(
        text
      )
    ) {
      return 'critical';
    }

    // High priority keywords
    if (
      /\b(high|important|priority|asap|soon|needed|necessary)\b/.test(text)
    ) {
      return 'high';
    }

    // Low priority keywords
    if (
      /\b(low|optional|nice to have|nice-to-have|future|later|maybe)\b/.test(
        text
      )
    ) {
      return 'low';
    }

    // Default to medium
    return 'medium';
  }

  /**
   * Create todos from plan text
   */
  async createTodosFromPlan(
    workspacePath: string,
    taskId: string,
    planText: string
  ): Promise<Todo[]> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const taskRepo = new TaskRepository(dbManager);

      // Get task to get project ID
      const task = taskRepo.getById(taskId);
      if (!task) {
        throw new Error(`Task not found: ${taskId}`);
      }

      // Extract todos from plan
      const extractedTodos = this.extractTodosFromPlan(planText);

      // Create todos in database
      const createdTodos: Todo[] = [];
      for (let i = 0; i < extractedTodos.length; i++) {
        const extracted = extractedTodos[i];
        const todo = todoRepo.create({
          taskId,
          projectId: task.projectId,
          title: extracted.title,
          description: extracted.description || null,
          priority: extracted.priority || 'medium',
          orderIndex: i,
          workspacePath: task.workspacePath || resolvedPath,
          assignedAgent: task.assignedAgent || null,
        });
        createdTodos.push(todo);
      }

      return createdTodos;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get todos by task
   */
  async getTodosByTask(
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
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get pending todos for processing
   */
  async getPendingTodos(workspacePath: string, taskId?: string): Promise<Todo[]> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.getPendingTodos(taskId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Update todo status
   */
  async updateTodoStatus(
    workspacePath: string,
    todoId: string,
    status: TodoStatus
  ): Promise<Todo | null> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.update(todoId, { status });
    } finally {
      dbManager.close();
    }
  }

  /**
   * Complete todo
   */
  async completeTodo(
    workspacePath: string,
    todoId: string
  ): Promise<Todo | null> {
    return this.updateTodoStatus(workspacePath, todoId, 'completed');
  }

  /**
   * Check if all todos for a task are completed
   */
  async checkTodosCompletion(
    workspacePath: string,
    taskId: string
  ): Promise<boolean> {
    const todos = await this.getTodosByTask(workspacePath, taskId);
    if (todos.length === 0) {
      return false; // No todos means not completed
    }
    return todos.every((todo) => todo.status === 'completed');
  }
}

export const todoService = new TodoService();
