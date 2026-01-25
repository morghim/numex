/**
 * Todo Specifications
 * Pre-built specifications for common Todo queries
 */

import { BaseSpecification, SqlQuery } from './ISpecification.js';
import { Todo, TodoStatus, TodoPriority } from '../interfaces/ITodoRepository.js';

/**
 * Specification for finding todos by status
 */
export class TodoByStatusSpecification extends BaseSpecification<Todo> {
  constructor(private status: TodoStatus) {
    super();
  }

  toSql(): SqlQuery {
    return {
      query: 'status = ?',
      params: [this.status],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    return todo.status === this.status;
  }
}

/**
 * Specification for finding todos by priority
 */
export class TodoByPrioritySpecification extends BaseSpecification<Todo> {
  constructor(private priority: TodoPriority) {
    super();
  }

  toSql(): SqlQuery {
    return {
      query: 'priority = ?',
      params: [this.priority],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    return todo.priority === this.priority;
  }
}

/**
 * Specification for finding todos by task ID
 */
export class TodoByTaskSpecification extends BaseSpecification<Todo> {
  constructor(private taskId: string) {
    super();
  }

  toSql(): SqlQuery {
    return {
      query: 'task_id = ?',
      params: [this.taskId],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    return todo.taskId === this.taskId;
  }
}

/**
 * Specification for finding assigned todos
 */
export class TodoAssignedSpecification extends BaseSpecification<Todo> {
  toSql(): SqlQuery {
    return {
      query: 'assigned_agent IS NOT NULL',
      params: [],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    return todo.assignedAgent !== null;
  }
}

/**
 * Specification for finding unassigned todos
 */
export class TodoUnassignedSpecification extends BaseSpecification<Todo> {
  toSql(): SqlQuery {
    return {
      query: 'assigned_agent IS NULL',
      params: [],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    return todo.assignedAgent === null;
  }
}

/**
 * Specification for finding todos assigned to specific agent
 */
export class TodoByAgentSpecification extends BaseSpecification<Todo> {
  constructor(private agentId: string) {
    super();
  }

  toSql(): SqlQuery {
    return {
      query: 'assigned_agent = ?',
      params: [this.agentId],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    return todo.assignedAgent === this.agentId;
  }
}

/**
 * Specification for finding completed todos
 */
export class TodoCompletedSpecification extends BaseSpecification<Todo> {
  toSql(): SqlQuery {
    return {
      query: "status = 'completed' AND completed_at IS NOT NULL",
      params: [],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    return todo.status === 'completed' && todo.completedAt !== null;
  }
}

/**
 * Specification for finding overdue todos (created more than N days ago and not completed)
 */
export class TodoOverdueSpecification extends BaseSpecification<Todo> {
  constructor(private days: number) {
    super();
  }

  toSql(): SqlQuery {
    return {
      query: `status != 'completed' AND JULIANDAY('now') - JULIANDAY(created_at) > ?`,
      params: [this.days],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    if (todo.status === 'completed') return false;

    const daysSinceCreation =
      (Date.now() - todo.createdAt.getTime()) / (1000 * 60 * 60 * 24);

    return daysSinceCreation > this.days;
  }
}

/**
 * Specification for finding high priority pending todos
 */
export class HighPriorityPendingTodosSpec extends BaseSpecification<Todo> {
  constructor() {
    super();
  }

  toSql(): SqlQuery {
    return {
      query: "(status = 'pending' OR status = 'blocked') AND (priority = 'critical' OR priority = 'high')",
      params: [],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    return (
      (todo.status === 'pending' || todo.status === 'blocked') &&
      (todo.priority === 'critical' || todo.priority === 'high')
    );
  }
}

/**
 * Specification for finding todos created after a specific date
 */
export class TodoCreatedAfterSpecification extends BaseSpecification<Todo> {
  constructor(private date: Date) {
    super();
  }

  toSql(): SqlQuery {
    return {
      query: 'created_at > ?',
      params: [this.date.toISOString()],
    };
  }

  isSatisfiedBy(todo: Todo): boolean {
    return todo.createdAt > this.date;
  }
}

/**
 * Example: Complex specification composition
 * Find high priority pending todos assigned to a specific agent
 */
export function findUrgentTodosForAgent(agentId: string) {
  const highPriority = new TodoByPrioritySpecification('high')
    .or(new TodoByPrioritySpecification('critical'));

  const pending = new TodoByStatusSpecification('pending');
  const assigned = new TodoByAgentSpecification(agentId);

  return highPriority.and(pending).and(assigned);
}

/**
 * Example: Find actionable todos
 * Pending todos that are unassigned or high priority
 */
export function findActionableTodos() {
  const pending = new TodoByStatusSpecification('pending');
  const unassigned = new TodoUnassignedSpecification();
  const highPriority = new TodoByPrioritySpecification('high')
    .or(new TodoByPrioritySpecification('critical'));

  return pending.and(unassigned.or(highPriority));
}
