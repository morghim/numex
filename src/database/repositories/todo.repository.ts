/**
 * Todo Repository (Legacy)
 * Database operations for todos.
 * @deprecated Prefer TodoRepository from TodoRepository.new.js (or repositories/index.js).
 * New code should use the interface-based implementation; this file is kept for backward compatibility during migration.
 */

import { DatabaseManager, type DbInstance } from '../db.js';

interface DatabaseRow {
  id: string;
  task_id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  order_index: number;
  assigned_agent: string | null;
  workspace_path: string | null;
  metadata: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export type TodoStatus = 'pending' | 'in_progress' | 'completed' | 'blocked';
export type TodoPriority = 'critical' | 'high' | 'medium' | 'low';

export interface Todo {
  id: string;
  taskId: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TodoStatus;
  priority: TodoPriority;
  orderIndex: number;
  assignedAgent: string | null;
  workspacePath: string | null;
  metadata: Record<string, any> | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

export interface CreateTodoInput {
  id?: string;
  taskId: string;
  projectId: string;
  title: string;
  description?: string | null;
  status?: TodoStatus;
  priority?: TodoPriority;
  orderIndex?: number;
  assignedAgent?: string | null;
  workspacePath?: string | null;
  metadata?: Record<string, any> | null;
}

export interface UpdateTodoInput {
  title?: string;
  description?: string | null;
  status?: TodoStatus;
  priority?: TodoPriority;
  orderIndex?: number;
  assignedAgent?: string | null;
  workspacePath?: string | null;
  metadata?: Record<string, any> | null;
}

export class TodoRepository {
  private db: DbInstance;

  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }

  /**
   * Create a new todo
   */
  create(input: CreateTodoInput): Todo {
    if (!input.taskId || typeof input.taskId !== 'string') {
      throw new Error('Task ID is required');
    }
    if (!input.projectId || typeof input.projectId !== 'string') {
      throw new Error('Project ID is required');
    }
    if (!input.title || typeof input.title !== 'string' || input.title.trim().length === 0) {
      throw new Error('Todo title is required');
    }

    const id = input.id || `todo-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
    const status = input.status || 'pending';
    const priority = input.priority || 'medium';
    const orderIndex = input.orderIndex ?? 0;

    const stmt = this.db.prepare(`
      INSERT INTO todos (
        id, task_id, project_id, title, description,
        status, priority, order_index, assigned_agent, workspace_path, metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      input.taskId,
      input.projectId,
      input.title,
      input.description || null,
      status,
      priority,
      orderIndex,
      input.assignedAgent || null,
      input.workspacePath || null,
      input.metadata ? JSON.stringify(input.metadata) : null
    );

    return this.getById(id)!;
  }

  /**
   * Get todo by ID
   */
  getById(id: string): Todo | null {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid todo ID');
    }

    const stmt = this.db.prepare('SELECT * FROM todos WHERE id = ?');
    const row = stmt.get(id) as DatabaseRow | undefined;

    if (!row) return null;

    return this.mapRow(row);
  }

  /**
   * Get todos by task ID
   */
  getByTaskId(taskId: string, status?: TodoStatus): Todo[] {
    if (!taskId || typeof taskId !== 'string') {
      throw new Error('Invalid task ID');
    }

    let query = 'SELECT * FROM todos WHERE task_id = ?';
    const params: (string | number)[] = [taskId];

    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    query += ' ORDER BY order_index ASC, created_at ASC';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as DatabaseRow[];

    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Get todos by project ID
   */
  getByProjectId(projectId: string, status?: TodoStatus): Todo[] {
    if (!projectId || typeof projectId !== 'string') {
      throw new Error('Invalid project ID');
    }

    let query = 'SELECT * FROM todos WHERE project_id = ?';
    const params: (string | number)[] = [projectId];

    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    query += ' ORDER BY order_index ASC, created_at ASC';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as DatabaseRow[];

    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Get todos by agent ID
   */
  getByAgentId(agentId: string, status?: TodoStatus): Todo[] {
    if (!agentId || typeof agentId !== 'string') {
      throw new Error('Invalid agent ID');
    }

    let query = 'SELECT * FROM todos WHERE assigned_agent = ?';
    const params: (string | number)[] = [agentId];

    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    query += `
      ORDER BY
        CASE priority
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
        END,
        order_index ASC,
        created_at ASC
    `;

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as DatabaseRow[];

    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Get pending todos ordered by priority.
   * Includes both 'pending' and 'in_progress' todos so that stale in_progress
   * items (e.g. left behind by a crashed/timed-out agent) are not permanently lost.
   */
  getPendingTodos(taskId?: string): Todo[] {
    let query = `
      SELECT * FROM todos
      WHERE status IN ('pending', 'in_progress')
    `;
    const params: (string | number)[] = [];

    if (taskId) {
      query += ' AND task_id = ?';
      params.push(taskId);
    }

    query += `
      ORDER BY
        CASE priority
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
        END,
        order_index ASC,
        created_at ASC
    `;

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as DatabaseRow[];

    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Update todo
   */
  update(id: string, updates: UpdateTodoInput): Todo | null {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid todo ID');
    }

    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    if (updates.title !== undefined) {
      fields.push('title = ?');
      values.push(updates.title);
    }
    if (updates.description !== undefined) {
      fields.push('description = ?');
      values.push(updates.description);
    }
    if (updates.status !== undefined) {
      fields.push('status = ?');
      values.push(updates.status);
      // Auto-set completed_at when status is completed
      if (updates.status === 'completed') {
        fields.push('completed_at = CURRENT_TIMESTAMP');
      } else {
        // Clear completed_at for any non-completed status
        fields.push('completed_at = NULL');
      }
    }
    if (updates.priority !== undefined) {
      fields.push('priority = ?');
      values.push(updates.priority);
    }
    if (updates.orderIndex !== undefined) {
      fields.push('order_index = ?');
      values.push(updates.orderIndex);
    }
    if (updates.assignedAgent !== undefined) {
      fields.push('assigned_agent = ?');
      values.push(updates.assignedAgent);
    }
    if (updates.workspacePath !== undefined) {
      fields.push('workspace_path = ?');
      values.push(updates.workspacePath);
    }
    if (updates.metadata !== undefined) {
      fields.push('metadata = ?');
      values.push(updates.metadata ? JSON.stringify(updates.metadata) : null);
    }

    if (fields.length === 0) {
      return this.getById(id);
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    const stmt = this.db.prepare(
      `UPDATE todos SET ${fields.join(', ')} WHERE id = ?`
    );
    stmt.run(...values);

    return this.getById(id);
  }

  /**
   * Delete todo
   */
  delete(id: string): boolean {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid todo ID');
    }

    const stmt = this.db.prepare('DELETE FROM todos WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  /**
   * Delete all todos for a task
   */
  deleteByTaskId(taskId: string): number {
    if (!taskId || typeof taskId !== 'string') {
      throw new Error('Invalid task ID');
    }

    const stmt = this.db.prepare('DELETE FROM todos WHERE task_id = ?');
    const result = stmt.run(taskId);
    return result.changes;
  }

  /**
   * Map database row to Todo object
   */
  private mapRow(row: DatabaseRow): Todo {
    const safeParse = (jsonStr: string | null, defaultValue: Record<string, any> | null = null): Record<string, any> | null => {
      if (!jsonStr) return defaultValue;
      try {
        return JSON.parse(jsonStr);
      } catch {
        return defaultValue;
      }
    };

    return {
      id: row.id,
      taskId: row.task_id,
      projectId: row.project_id,
      title: row.title,
      description: row.description,
      status: row.status as TodoStatus,
      priority: row.priority as TodoPriority,
      orderIndex: row.order_index,
      assignedAgent: row.assigned_agent,
      workspacePath: row.workspace_path,
      metadata: safeParse(row.metadata),
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      completedAt: row.completed_at ? new Date(row.completed_at) : null,
    };
  }

  /**
   * Add a dependency between two todos
   */
  addDependency(todoId: string, dependsOnTodoId: string): void {
    if (todoId === dependsOnTodoId) {
      throw new Error('Todo cannot depend on itself');
    }

    // Check if dependency already exists
    const existing = this.db
      .prepare('SELECT id FROM todo_dependencies WHERE todo_id = ? AND depends_on_todo_id = ?')
      .get(todoId, dependsOnTodoId);

    if (existing) {
      return; // Dependency already exists
    }

    // Check for circular dependencies
    if (this.wouldCreateCycle(todoId, dependsOnTodoId)) {
      throw new Error('Adding this dependency would create a circular dependency');
    }

    const id = `dep-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
    const stmt = this.db.prepare(
      'INSERT INTO todo_dependencies (id, todo_id, depends_on_todo_id) VALUES (?, ?, ?)'
    );
    stmt.run(id, todoId, dependsOnTodoId);
  }

  /**
   * Remove a dependency between two todos
   */
  removeDependency(todoId: string, dependsOnTodoId: string): void {
    const stmt = this.db.prepare(
      'DELETE FROM todo_dependencies WHERE todo_id = ? AND depends_on_todo_id = ?'
    );
    stmt.run(todoId, dependsOnTodoId);
  }

  /**
   * Get all dependencies for a todo (todos this todo depends on)
   */
  getDependencies(todoId: string): Todo[] {
    const stmt = this.db.prepare(`
      SELECT t.* FROM todos t
      INNER JOIN todo_dependencies td ON t.id = td.depends_on_todo_id
      WHERE td.todo_id = ?
    `);
    const rows = stmt.all(todoId) as DatabaseRow[];
    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Get all dependents of a todo (todos that depend on this todo)
   */
  getDependents(todoId: string): Todo[] {
    const stmt = this.db.prepare(`
      SELECT t.* FROM todos t
      INNER JOIN todo_dependencies td ON t.id = td.todo_id
      WHERE td.depends_on_todo_id = ?
    `);
    const rows = stmt.all(todoId) as DatabaseRow[];
    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Check if a todo has all its dependencies completed
   */
  hasAllDependenciesCompleted(todoId: string): boolean {
    const dependencies = this.getDependencies(todoId);
    if (dependencies.length === 0) {
      return true; // No dependencies, so all are "completed"
    }
    return dependencies.every((dep) => dep.status === 'completed');
  }

  /**
   * Get todos that are ready to work on (pending/in_progress with all dependencies completed).
   * Includes 'in_progress' so that stale items left behind by a crashed agent are retried.
   */
  getReadyTodos(taskId?: string): Todo[] {
    let query = `
      SELECT DISTINCT t.* FROM todos t
      WHERE t.status IN ('pending', 'in_progress')
        AND NOT EXISTS (
          SELECT 1 FROM todo_dependencies td
          INNER JOIN todos dep ON dep.id = td.depends_on_todo_id
          WHERE td.todo_id = t.id
            AND dep.status != 'completed'
        )
    `;
    const params: (string | number)[] = [];

    if (taskId) {
      query += ' AND t.task_id = ?';
      params.push(taskId);
    }

    query += `
      ORDER BY
        CASE t.priority
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
        END,
        t.order_index ASC,
        t.created_at ASC
    `;

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as DatabaseRow[];
    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Reset stale in_progress todos back to pending.
   * A todo is considered stale if it has been in_progress for longer than
   * the given threshold (default 10 minutes).
   * Returns the number of todos that were reset.
   */
  resetStaleTodos(taskId?: string, staleMinutes: number = 10): number {
    let query = `
      UPDATE todos
      SET status = 'pending', updated_at = CURRENT_TIMESTAMP
      WHERE status = 'in_progress'
        AND updated_at < datetime('now', '-' || ? || ' minutes')
    `;
    const params: (string | number)[] = [staleMinutes];

    if (taskId) {
      query += ' AND task_id = ?';
      params.push(taskId);
    }

    const stmt = this.db.prepare(query);
    const result = stmt.run(...params);
    return result.changes;
  }

  /**
   * Check if adding a dependency would create a cycle
   */
  private wouldCreateCycle(todoId: string, dependsOnTodoId: string): boolean {
    // Use DFS to check if dependsOnTodoId can reach todoId (which would create a cycle)
    const visited = new Set<string>();
    const stack: string[] = [dependsOnTodoId];

    while (stack.length > 0) {
      const current = stack.pop()!;
      if (current === todoId) {
        return true; // Cycle detected
      }
      if (visited.has(current)) {
        continue;
      }
      visited.add(current);

      // Get todos that current depends on
      const deps = this.db
        .prepare('SELECT depends_on_todo_id FROM todo_dependencies WHERE todo_id = ?')
        .all(current) as Array<{ depends_on_todo_id: string }>;

      for (const dep of deps) {
        stack.push(dep.depends_on_todo_id);
      }
    }

    return false; // No cycle
  }
}
