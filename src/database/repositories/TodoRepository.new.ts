/**
 * Todo Repository Implementation
 * Clean, organized repository following best practices
 */

import type * as BetterSqlite3 from 'better-sqlite3';
import { BaseRepository } from './base/BaseRepository.js';
import {
  ITodoRepository,
  Todo,
  TodoStatus,
  TodoPriority,
  CreateTodoInput,
  UpdateTodoInput,
  TodoWithDependencies,
  TodoStatistics,
} from './interfaces/ITodoRepository.js';
import { ISpecification } from './specifications/ISpecification.js';
import { ValidationError } from './base/types.js';
import { DatabaseManager } from '../db.js';

/**
 * Database row interface
 */
interface TodoRow {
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

/**
 * Todo Repository Implementation
 */
export class TodoRepository
  extends BaseRepository<Todo, string>
  implements ITodoRepository
{
  constructor(dbManager: DatabaseManager) {
    super(dbManager.getDatabase(), 'todos');
  }

  /**
   * Map database row to Todo entity
   */
  protected mapRowToEntity(row: Record<string, unknown>): Todo {
    const r = row as unknown as TodoRow;
    return {
      id: r.id,
      taskId: r.task_id,
      projectId: r.project_id,
      title: r.title,
      description: r.description,
      status: r.status as TodoStatus,
      priority: r.priority as TodoPriority,
      orderIndex: r.order_index,
      assignedAgent: r.assigned_agent,
      workspacePath: r.workspace_path,
      metadata: r.metadata ? JSON.parse(r.metadata) : null,
      createdAt: new Date(r.created_at),
      updatedAt: new Date(r.updated_at),
      completedAt: r.completed_at ? new Date(r.completed_at) : null,
    };
  }

  /**
   * Map Todo entity to database row
   */
  protected mapEntityToRow(entity: Partial<Todo>): Record<string, unknown> {
    const row: Partial<TodoRow> = {};

    if (entity.id) row.id = entity.id;
    if (entity.taskId) row.task_id = entity.taskId;
    if (entity.projectId) row.project_id = entity.projectId;
    if (entity.title) row.title = entity.title;
    if (entity.description !== undefined) row.description = entity.description;
    if (entity.status) row.status = entity.status;
    if (entity.priority) row.priority = entity.priority;
    if (entity.orderIndex !== undefined) row.order_index = entity.orderIndex;
    if (entity.assignedAgent !== undefined)
      row.assigned_agent = entity.assignedAgent;
    if (entity.workspacePath !== undefined)
      row.workspace_path = entity.workspacePath;
    if (entity.metadata !== undefined)
      row.metadata = entity.metadata ? JSON.stringify(entity.metadata) : null;
    if (entity.completedAt !== undefined)
      row.completed_at = entity.completedAt?.toISOString() || null;

    return row;
  }

  /**
   * Validate Todo data
   */
  protected validate(data: Partial<Todo>): ValidationError[] {
    const errors = super.validate(data);

    if ('title' in data && (!data.title || data.title.trim().length === 0)) {
      errors.push({
        field: 'title',
        message: 'Title is required',
      });
    }

    if ('taskId' in data && !data.taskId) {
      errors.push({
        field: 'taskId',
        message: 'Task ID is required',
      });
    }

    if ('projectId' in data && !data.projectId) {
      errors.push({
        field: 'projectId',
        message: 'Project ID is required',
      });
    }

    if (
      'status' in data &&
      data.status &&
      !['pending', 'in_progress', 'completed', 'blocked'].includes(data.status)
    ) {
      errors.push({
        field: 'status',
        message: 'Invalid status value',
        value: data.status,
      });
    }

    if (
      'priority' in data &&
      data.priority &&
      !['critical', 'high', 'medium', 'low'].includes(data.priority)
    ) {
      errors.push({
        field: 'priority',
        message: 'Invalid priority value',
        value: data.priority,
      });
    }

    return errors;
  }

  // ==================== ITodoRepository Implementation ====================

  async findByTaskId(taskId: string): Promise<Todo[]> {
    return this.findBy({ taskId } as Partial<Todo>);
  }

  async findByProjectId(projectId: string): Promise<Todo[]> {
    return this.findBy({ projectId } as Partial<Todo>);
  }

  async findByStatus(status: TodoStatus): Promise<Todo[]> {
    return this.findBy({ status } as Partial<Todo>);
  }

  async findByPriority(priority: TodoPriority): Promise<Todo[]> {
    return this.findBy({ priority } as Partial<Todo>);
  }

  async findByAgent(agentId: string): Promise<Todo[]> {
    return this.findBy({ assignedAgent: agentId } as Partial<Todo>);
  }

  async findBySpecification(spec: ISpecification<Todo>): Promise<Todo[]> {
    const { query, params } = spec.toSql();
    const sql = `SELECT * FROM ${this.tableName} WHERE ${query}`;
    const rows = await this.raw(sql, params);
    return rows.map((row) => this.mapRowToEntity(row));
  }

  async findPending(): Promise<Todo[]> {
    return this.findByStatus('pending');
  }

  async findInProgress(): Promise<Todo[]> {
    return this.findByStatus('in_progress');
  }

  async findCompleted(): Promise<Todo[]> {
    return this.findByStatus('completed');
  }

  async findBlocked(): Promise<Todo[]> {
    return this.findByStatus('blocked');
  }

  async findWithDependencies(id: string): Promise<TodoWithDependencies | null> {
    const todo = await this.findById(id);
    if (!todo) return null;

    const dependencies = await this.getDependencies(id);
    const dependents = await this.getDependents(id);

    return {
      ...todo,
      dependencies,
      dependents,
    };
  }

  async updateStatus(id: string, status: TodoStatus): Promise<Todo | null> {
    const updateData: Partial<Todo> = { status };

    if (status === 'completed') {
      updateData.completedAt = new Date();
    }

    return this.update(id, updateData);
  }

  async updatePriority(
    id: string,
    priority: TodoPriority
  ): Promise<Todo | null> {
    return this.update(id, { priority } as Partial<Todo>);
  }

  async markCompleted(id: string): Promise<Todo | null> {
    return this.updateStatus(id, 'completed');
  }

  async markBlocked(id: string): Promise<Todo | null> {
    return this.updateStatus(id, 'blocked');
  }

  async reorder(ids: string[]): Promise<void> {
    const transaction = this.db.transaction(() => {
      ids.forEach((id, index) => {
        const stmt = this.db.prepare(
          `UPDATE ${this.tableName} SET order_index = ? WHERE id = ?`
        );
        stmt.run(index, id);
      });
    });

    transaction();
  }

  async getStatistics(projectId?: string): Promise<TodoStatistics> {
    let whereClause = '';
    const params: any[] = [];

    if (projectId) {
      whereClause = 'WHERE project_id = ?';
      params.push(projectId);
    }

    // Get total count
    const totalStmt = this.db.prepare(
      `SELECT COUNT(*) as count FROM ${this.tableName} ${whereClause}`
    );
    const { count: total } = totalStmt.get(...params) as { count: number };

    // Get counts by status
    const statusStmt = this.db.prepare(
      `SELECT status, COUNT(*) as count FROM ${this.tableName} ${whereClause} GROUP BY status`
    );
    const statusRows = statusStmt.all(...params) as Array<{
      status: TodoStatus;
      count: number;
    }>;

    const byStatus: Record<TodoStatus, number> = {
      pending: 0,
      in_progress: 0,
      completed: 0,
      blocked: 0,
    };

    statusRows.forEach((row) => {
      byStatus[row.status] = row.count;
    });

    // Get counts by priority
    const priorityStmt = this.db.prepare(
      `SELECT priority, COUNT(*) as count FROM ${this.tableName} ${whereClause} GROUP BY priority`
    );
    const priorityRows = priorityStmt.all(...params) as Array<{
      priority: TodoPriority;
      count: number;
    }>;

    const byPriority: Record<TodoPriority, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    };

    priorityRows.forEach((row) => {
      byPriority[row.priority] = row.count;
    });

    // Calculate average completion time
    const avgStmt = this.db.prepare(
      `SELECT AVG(JULIANDAY(completed_at) - JULIANDAY(created_at)) as avg_days 
       FROM ${this.tableName} 
       WHERE completed_at IS NOT NULL ${projectId ? 'AND project_id = ?' : ''}`
    );
    const avgResult = avgStmt.get(...(projectId ? [projectId] : [])) as {
      avg_days: number | null;
    };

    const avgCompletionTime = avgResult.avg_days
      ? avgResult.avg_days * 24 * 60 * 60 * 1000 // Convert days to milliseconds
      : null;

    return {
      total,
      byStatus,
      byPriority,
      avgCompletionTime,
    };
  }

  async countByStatus(status: TodoStatus): Promise<number> {
    return this.count({ status } as Partial<Todo>);
  }

  async countByPriority(priority: TodoPriority): Promise<number> {
    return this.count({ priority } as Partial<Todo>);
  }

  async getNextOrderIndex(taskId: string): Promise<number> {
    const stmt = this.db.prepare(
      `SELECT MAX(order_index) as max_index FROM ${this.tableName} WHERE task_id = ?`
    );
    const result = stmt.get(taskId) as { max_index: number | null };

    return (result.max_index || 0) + 1;
  }

  async addDependency(todoId: string, dependsOnId: string): Promise<void> {
    // Check for circular dependency
    const hasCircular = await this.hasCircularDependency(todoId, dependsOnId);
    if (hasCircular) {
      throw new Error('Circular dependency detected');
    }

    const stmt = this.db.prepare(
      `INSERT OR IGNORE INTO todo_dependencies (todo_id, depends_on_id) VALUES (?, ?)`
    );
    stmt.run(todoId, dependsOnId);
  }

  async removeDependency(todoId: string, dependsOnId: string): Promise<void> {
    const stmt = this.db.prepare(
      `DELETE FROM todo_dependencies WHERE todo_id = ? AND depends_on_id = ?`
    );
    stmt.run(todoId, dependsOnId);
  }

  async getDependencies(todoId: string): Promise<Todo[]> {
    const stmt = this.db.prepare(
      `SELECT t.* FROM ${this.tableName} t
       INNER JOIN todo_dependencies td ON t.id = td.depends_on_id
       WHERE td.todo_id = ?`
    );
    const rows = stmt.all(todoId) as Record<string, unknown>[];

    return rows.map((row) => this.mapRowToEntity(row));
  }

  async getDependents(todoId: string): Promise<Todo[]> {
    const stmt = this.db.prepare(
      `SELECT t.* FROM ${this.tableName} t
       INNER JOIN todo_dependencies td ON t.id = td.todo_id
       WHERE td.depends_on_id = ?`
    );
    const rows = stmt.all(todoId) as Record<string, unknown>[];

    return rows.map((row) => this.mapRowToEntity(row));
  }

  async hasCircularDependency(
    todoId: string,
    dependsOnId: string
  ): Promise<boolean> {
    // Check if dependsOnId depends on todoId (directly or indirectly)
    const visited = new Set<string>();
    const queue = [dependsOnId];

    while (queue.length > 0) {
      const currentId = queue.shift()!;

      if (currentId === todoId) {
        return true; // Circular dependency found
      }

      if (visited.has(currentId)) {
        continue;
      }

      visited.add(currentId);

      const dependencies = await this.getDependencies(currentId);
      queue.push(...dependencies.map((d) => d.id));
    }

    return false;
  }
}
