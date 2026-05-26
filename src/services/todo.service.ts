/**
 * Todo Service
 * Business logic for todo management
 */

import * as path from 'path';
import { createProjectDatabase } from '../database/db.js';
import {
  TodoRepository,
  CreateTodoInput,
  Todo,
  TodoStatus,
  TodoPriority,
} from '../database/repositories/todo.repository.js';
import { TaskRepository } from '../database/repositories/task.repository.js';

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
   * Validate todo title
   */
  private validateTodoTitle(title: string): boolean {
    if (!title || title.trim().length === 0) {
      return false;
    }
    
    // Minimum length check
    if (title.trim().length < 3) {
      return false;
    }
    
    // Skip common non-meaningful patterns
    const skipPatterns = [
      /^[-*]\s*$/, // Just a dash or asterisk
      /^\.\.\./, // Ellipsis
      /^etc\.?$/i, // etc
      /^and so on/i,
      /^tbd$/i, // To be determined
      /^todo$/i, // Just "todo"
    ];
    
    return !skipPatterns.some((pattern) => pattern.test(title.trim()));
  }

  /**
   * Normalize todo title for deduplication
   */
  private normalizeTodoTitle(title: string): string {
    return title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s]/g, '') // Remove punctuation
      .replace(/\s+/g, ' ') // Normalize whitespace
      .substring(0, 100); // Limit length
  }

  /**
   * Check if two todos are similar (for deduplication)
   */
  private areTodosSimilar(todo1: ExtractedTodo, todo2: ExtractedTodo): boolean {
    const normalized1 = this.normalizeTodoTitle(todo1.title);
    const normalized2 = this.normalizeTodoTitle(todo2.title);
    
    // Exact match after normalization
    if (normalized1 === normalized2) {
      return true;
    }
    
    // Check if one is a substring of the other (for similar todos)
    if (normalized1.length > 10 && normalized2.length > 10) {
      if (normalized1.includes(normalized2) || normalized2.includes(normalized1)) {
        return true;
      }
    }
    
    // Calculate simple similarity (word overlap)
    const words1 = new Set(normalized1.split(' ').filter((w) => w.length > 3));
    const words2 = new Set(normalized2.split(' ').filter((w) => w.length > 3));
    
    if (words1.size === 0 || words2.size === 0) {
      return false;
    }
    
    const intersection = new Set(Array.from(words1).filter((w) => words2.has(w)));
    const union = new Set([...Array.from(words1), ...Array.from(words2)]);
    
    // Jaccard similarity > 0.7 means similar
    const similarity = intersection.size / union.size;
    return similarity > 0.7;
  }

  /**
   * Extract todos from plan text
   * Parses markdown lists to extract todos with validation and deduplication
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

        // Validate todo title
        if (!this.validateTodoTitle(title)) {
          continue; // Skip invalid todos
        }

        // Determine priority based on keywords
        const priority = this.determinePriority(title, description, currentSection);

        const newTodo: ExtractedTodo = {
          title,
          description,
          priority,
        };

        // Check for duplicates before adding
        const isDuplicate = todos.some((existingTodo) =>
          this.areTodosSimilar(existingTodo, newTodo)
        );

        if (!isDuplicate) {
          todos.push(newTodo);
          orderIndex++;
        }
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
   * Create a single todo
   */
  async createTodo(
    workspacePath: string,
    taskId: string,
    title: string,
    description?: string,
    priority?: TodoPriority
  ): Promise<Todo> {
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

      const todo = todoRepo.create({
        taskId,
        projectId: task.projectId,
        title,
        description: description || null,
        priority: priority || 'medium',
        orderIndex: 0,
        workspacePath: task.workspacePath || resolvedPath,
        assignedAgent: task.assignedAgent || null,
      });

      return todo;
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
   * Get ready todos (pending with all dependencies completed)
   */
  async getReadyTodos(workspacePath: string, taskId?: string): Promise<Todo[]> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.getReadyTodos(taskId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Add a dependency between two todos
   */
  async addDependency(
    workspacePath: string,
    todoId: string,
    dependsOnTodoId: string
  ): Promise<void> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      todoRepo.addDependency(todoId, dependsOnTodoId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get dependencies for a todo
   */
  async getDependencies(workspacePath: string, todoId: string): Promise<Todo[]> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.getDependencies(todoId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Check if a todo has all dependencies completed
   */
  async hasAllDependenciesCompleted(workspacePath: string, todoId: string): Promise<boolean> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.hasAllDependenciesCompleted(todoId);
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
      return false; // No todos means there's nothing to complete yet
    }
    return todos.every((todo) => todo.status === 'completed');
  }

  /**
   * Get todos by agent ID
   */
  async getTodosByAgent(
    workspacePath: string,
    agentId: string,
    status?: TodoStatus
  ): Promise<Todo[]> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.getByAgentId(agentId, status);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Reset stale in_progress todos back to pending.
   * Returns the number of todos that were reset.
   */
  async resetStaleTodos(
    workspacePath: string,
    taskId?: string,
    staleMinutes: number = 10
  ): Promise<number> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.resetStaleTodos(taskId, staleMinutes);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Assign todo to agent
   */
  async assignTodoToAgent(
    workspacePath: string,
    todoId: string,
    agentId: string
  ): Promise<Todo | null> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      return todoRepo.update(todoId, { assignedAgent: agentId });
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get agent todo statistics
   */
  async getAgentTodoStats(
    workspacePath: string,
    agentId: string
  ): Promise<{ pending: number; in_progress: number; completed: number; blocked: number }> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const allTodos = todoRepo.getByAgentId(agentId);

      return {
        pending: allTodos.filter((t) => t.status === 'pending').length,
        in_progress: allTodos.filter((t) => t.status === 'in_progress').length,
        completed: allTodos.filter((t) => t.status === 'completed').length,
        blocked: allTodos.filter((t) => t.status === 'blocked').length,
      };
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get todos by task ID
   */
  async getTodosByTaskId(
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
   * Get todos by GitHub issue/PR number
   */
  async getTodosByIssueNumber(
    workspacePath: string,
    issueNumber: number,
    status?: TodoStatus
  ): Promise<Todo[]> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const { ProjectRepository } = await import('../database/repositories/project.repository.js');
      const projectRepo = new ProjectRepository(dbManager);
      const taskRepo = new TaskRepository(dbManager);
      const todoRepo = new TodoRepository(dbManager);

      // Get project by workspace path
      const resolvedWorkspacePath = path.resolve(workspacePath);
      const projects = projectRepo.getAll();
      const project = projects.find((p) => {
        const storedPath = path.resolve(p.workspacePath);
        return storedPath === resolvedWorkspacePath;
      });

      if (!project) {
        return [];
      }

      // Find task by GitHub issue number
      const tasks = taskRepo.getByProject(project.id);
      const task = tasks.find((t) => t.githubIssueNumber === issueNumber);

      if (!task) {
        return [];
      }

      // Get todos for that task
      return todoRepo.getByTaskId(task.id, status);
    } finally {
      dbManager.close();
    }
  }
}

export const todoService = new TodoService();
