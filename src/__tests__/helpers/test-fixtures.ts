/**
 * Test Fixtures
 * Common test data and helpers
 */

import { TaskRepository } from '../../database/repositories/task.repository';
import { TodoRepository, CreateTodoInput } from '../../database/repositories/todo.repository';
import { ProjectRepository } from '../../database/repositories/project.repository';
import { DatabaseManager } from '../../database/db';

export interface TestProject {
  id: string;
  name: string;
  githubRepo: string;
  workspacePath: string;
}

export interface TestTask {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  state?: string;
}

export interface TestTodo {
  id: string;
  taskId: string;
  projectId: string;
  title: string;
  status?: 'pending' | 'in_progress' | 'completed' | 'blocked';
  priority?: 'critical' | 'high' | 'medium' | 'low';
}

/**
 * Create a test project
 */
export function createTestProject(
  dbManager: DatabaseManager,
  overrides?: Partial<TestProject>
): TestProject {
  const projectRepo = new ProjectRepository(dbManager);
  const projectId = overrides?.id || `test-project-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  const workspacePath = overrides?.workspacePath || '/tmp/test-workspace';
  
  const project = projectRepo.create({
    id: projectId,
    name: overrides?.name || 'test-project',
    githubRepo: overrides?.githubRepo || 'test/test-repo',
    workspacePath: workspacePath,
    databasePath: `${workspacePath}/.db/project.db`,
    snapshotsDir: `${workspacePath}/.snapshots`,
    sessionsFile: `${workspacePath}/.sessions.json`,
  });

  return {
    id: project.id,
    name: project.name,
    githubRepo: project.githubRepo,
    workspacePath: project.workspacePath,
  };
}

/**
 * Create a test task
 */
export function createTestTask(
  dbManager: DatabaseManager,
  projectId: string,
  overrides?: Partial<TestTask>
): TestTask {
  const taskRepo = new TaskRepository(dbManager);
  const task = taskRepo.create({
    projectId,
    title: overrides?.title || 'Test Task',
    description: overrides?.description || 'Test task description',
    state: (overrides?.state as any) || 'backlog',
  });

  return {
    id: task.id,
    projectId: task.projectId,
    title: task.title,
    description: task.description || undefined,
    state: task.state,
  };
}

/**
 * Create a test todo
 */
export function createTestTodo(
  dbManager: DatabaseManager,
  taskId: string,
  projectId: string,
  overrides?: Partial<TestTodo>
): TestTodo {
  const todoRepo = new TodoRepository(dbManager);
  const todo = todoRepo.create({
    taskId,
    projectId,
    title: overrides?.title || 'Test Todo',
    status: overrides?.status || 'pending',
    priority: overrides?.priority || 'medium',
  });

  return {
    id: todo.id,
    taskId: todo.taskId,
    projectId: todo.projectId,
    title: todo.title,
    status: todo.status,
    priority: todo.priority,
  };
}

/**
 * Create multiple test todos
 */
export function createTestTodos(
  dbManager: DatabaseManager,
  taskId: string,
  projectId: string,
  count: number,
  options?: {
    status?: 'pending' | 'in_progress' | 'completed' | 'blocked';
    priority?: 'critical' | 'high' | 'medium' | 'low';
  }
): TestTodo[] {
  const todos: TestTodo[] = [];
  for (let i = 0; i < count; i++) {
    todos.push(
      createTestTodo(dbManager, taskId, projectId, {
        title: `Test Todo ${i + 1}`,
        status: options?.status || 'pending',
        priority: options?.priority || 'medium',
      })
    );
  }
  return todos;
}
