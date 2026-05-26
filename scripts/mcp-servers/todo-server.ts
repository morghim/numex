#!/usr/bin/env npx tsx
/**
 * Numex Todo MCP Server
 * Local stdio MCP server that exposes todo list tools backed by the Numex project database.
 * Compatible with the current "todo" MCP usage while adding explicit multi-workspace support.
 */

import * as path from 'path';
import { randomUUID } from 'crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createProjectDatabase } from '../../src/database/db.js';
import { ProjectRepository, type Project } from '../../src/database/repositories/project.repository.js';
import { TaskRepository, type Task } from '../../src/database/repositories/task.repository.js';
import {
  TodoRepository,
  type Todo,
  type TodoPriority,
  type TodoStatus,
} from '../../src/database/repositories/todo.repository.js';
import { todoVisualizationService } from '../../src/services/todo-visualization.service.js';
import { mapWorkspacePath } from '../../src/utils/workspace-path.js';

type TaskStatusFilter = 'pending' | 'in_progress' | 'completed' | 'blocked' | 'cancelled';

interface ExitCriterion {
  id: string;
  description: string;
  isMet: boolean;
  order: number;
  notes?: string;
  metAt?: string;
}

interface TodoMetadataShape {
  estimatedDuration?: number;
  tags?: string[];
  exitCriteria?: ExitCriterion[];
  implementationNotes?: string[];
}

interface WorkspaceContext {
  workspacePath: string;
  project: Project;
  projectRepo: ProjectRepository;
  taskRepo: TaskRepository;
  todoRepo: TodoRepository;
}

const server = new McpServer(
  {
    name: 'todo',
    version: '1.0.0',
  },
  {
    capabilities: {},
  }
);

function resolveWorkspacePath(workspacePath: string | undefined): string {
  const raw = workspacePath?.trim() || process.env.WORKSPACE_PATH || process.cwd();
  const mapped = mapWorkspacePath(raw);
  return path.normalize(path.resolve(mapped));
}

async function withWorkspaceContext<T>(
  workspacePathInput: string | undefined,
  fn: (ctx: WorkspaceContext) => Promise<T> | T
): Promise<T> {
  const workspacePath = resolveWorkspacePath(workspacePathInput);
  const dbManager = createProjectDatabase(workspacePath);
  await dbManager.initialize();

  try {
    const projectRepo = new ProjectRepository(dbManager);
    const taskRepo = new TaskRepository(dbManager);
    const todoRepo = new TodoRepository(dbManager);
    const project = projectRepo.getByWorkspacePath(workspacePath);

    if (!project) {
      throw new Error(
        `No Numex project found for workspace ${workspacePath}. Initialize the workspace before using the local todo MCP server.`
      );
    }

    return await fn({ workspacePath, project, projectRepo, taskRepo, todoRepo });
  } finally {
    dbManager.close();
  }
}

function parseProjectTag(task: Task): string | undefined {
  const entry = task.blockers.find((value) => value.startsWith('projectTag:'));
  return entry ? entry.slice('projectTag:'.length) : undefined;
}

function normalizeMetadata(todo: Todo): TodoMetadataShape {
  const metadata = todo.metadata ?? {};
  const exitCriteria: ExitCriterion[] = [];

  if (Array.isArray(metadata.exitCriteria)) {
    metadata.exitCriteria.forEach((criterion, index) => {
      if (!criterion || typeof criterion !== 'object') {
        return;
      }

      const maybeCriterion = criterion as Partial<ExitCriterion>;
      if (!maybeCriterion.description || typeof maybeCriterion.description !== 'string') {
        return;
      }

      exitCriteria.push({
        id:
          typeof maybeCriterion.id === 'string' && maybeCriterion.id.trim()
            ? maybeCriterion.id
            : randomUUID(),
        description: maybeCriterion.description,
        isMet: maybeCriterion.isMet === true,
        order: typeof maybeCriterion.order === 'number' ? maybeCriterion.order : index,
        notes: typeof maybeCriterion.notes === 'string' ? maybeCriterion.notes : undefined,
        metAt: typeof maybeCriterion.metAt === 'string' ? maybeCriterion.metAt : undefined,
      });
    });
  }

  const tags = Array.isArray(metadata.tags)
    ? metadata.tags.filter((tag): tag is string => typeof tag === 'string')
    : [];

  const implementationNotes = Array.isArray(metadata.implementationNotes)
    ? metadata.implementationNotes.filter((note): note is string => typeof note === 'string')
    : [];

  return {
    estimatedDuration:
      typeof metadata.estimatedDuration === 'number' ? metadata.estimatedDuration : undefined,
    tags,
    exitCriteria,
    implementationNotes,
  };
}

function mergeMetadata(todo: Todo, patch: Partial<TodoMetadataShape>): TodoMetadataShape {
  const current = normalizeMetadata(todo);
  return {
    estimatedDuration:
      patch.estimatedDuration !== undefined ? patch.estimatedDuration : current.estimatedDuration,
    tags: patch.tags !== undefined ? patch.tags : current.tags,
    exitCriteria: patch.exitCriteria !== undefined ? patch.exitCriteria : current.exitCriteria,
    implementationNotes:
      patch.implementationNotes !== undefined
        ? patch.implementationNotes
        : current.implementationNotes,
  };
}

function numericPriorityToTodoPriority(priority?: number): TodoPriority {
  if ((priority ?? 3) >= 5) return 'critical';
  if ((priority ?? 3) >= 4) return 'high';
  if ((priority ?? 3) >= 3) return 'medium';
  return 'low';
}

function todoPriorityToNumeric(priority: TodoPriority): number {
  switch (priority) {
    case 'critical':
      return 5;
    case 'high':
      return 4;
    case 'medium':
      return 3;
    case 'low':
    default:
      return 2;
  }
}

function isArchivedTask(task: Task): boolean {
  return task.state.toUpperCase() === 'ARCHIVED';
}

function mapTodoStatus(status: TodoStatus): TaskStatusFilter {
  return status;
}

function taskMatchesStatus(task: Todo, status: TaskStatusFilter): boolean {
  if (status === 'cancelled') {
    return false;
  }
  return task.status === status;
}

function mapTodoItem(todoRepo: TodoRepository, todo: Todo) {
  const metadata = normalizeMetadata(todo);
  const dependencies = todoRepo.getDependencies(todo.id).map((dependency) => dependency.id);

  return {
    id: todo.id,
    title: todo.title,
    description: todo.description ?? undefined,
    status: mapTodoStatus(todo.status),
    priority: todoPriorityToNumeric(todo.priority),
    estimatedDuration: metadata.estimatedDuration,
    dependencies,
    tags: metadata.tags ?? [],
    exitCriteria: metadata.exitCriteria ?? [],
    implementationNotes: metadata.implementationNotes ?? [],
    createdAt: todo.createdAt.toISOString(),
    updatedAt: todo.updatedAt.toISOString(),
    completedAt: todo.completedAt?.toISOString() ?? null,
  };
}

function mapListSummary(task: Task, todos: Todo[]) {
  return {
    id: task.id,
    title: task.title,
    description: task.description ?? undefined,
    projectTag: parseProjectTag(task),
    archived: isArchivedTask(task),
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    taskCount: todos.length,
    completedCount: todos.filter((todo) => todo.status === 'completed').length,
  };
}

function buildExitCriteria(criteria: string[]): ExitCriterion[] {
  return criteria.map((description, index) => ({
    id: randomUUID(),
    description,
    isMet: false,
    order: index,
  }));
}

function sortItemsBy<T>(items: T[], compare: (left: T, right: T) => number): T[] {
  return [...items].sort(compare);
}

function scoreTodo(todo: Todo, query: string | undefined): number {
  if (!query) return 0;
  const loweredQuery = query.toLowerCase();
  const metadata = normalizeMetadata(todo);
  const haystack = `${todo.title} ${todo.description ?? ''} ${(metadata.tags ?? []).join(' ')}`.toLowerCase();
  if (!haystack.includes(loweredQuery)) return 0;
  const exactTitle = todo.title.toLowerCase().includes(loweredQuery) ? 3 : 0;
  const inDescription = (todo.description ?? '').toLowerCase().includes(loweredQuery) ? 1 : 0;
  const inTags = (metadata.tags ?? []).some((tag) => tag.toLowerCase().includes(loweredQuery)) ? 2 : 0;
  return exactTitle + inDescription + inTags;
}

function buildAsciiDag(todoRepo: TodoRepository, todos: Todo[]): string {
  if (todos.length === 0) {
    return 'No tasks in this list.';
  }

  return todos
    .map((todo) => {
      const dependencyTitles = todoRepo.getDependencies(todo.id).map((dependency) => dependency.title);
      if (dependencyTitles.length === 0) {
        return `- ${todo.title}`;
      }
      return `- ${todo.title}\n  depends on: ${dependencyTitles.join(', ')}`;
    })
    .join('\n');
}

const workspacePathField = z
  .string()
  .optional()
  .describe('Absolute or relative workspace path. For multi-workspace usage, always pass workspace_path explicitly.');

server.registerTool(
  'create_list',
  {
    description:
      'Create a todo list in the current Numex workspace. In Numex, the returned list ID is also the taskId used by shared agent workflows.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      title: z.string().min(1).max(1000),
      description: z.string().max(5000).optional(),
      projectTag: z.string().max(250).optional(),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ project, taskRepo, todoRepo }) => {
      const created = taskRepo.create({
        projectId: project.id,
        title: args.title,
        description: args.description ?? null,
        state: 'MCP_TODO_LIST',
        workspacePath: project.workspacePath,
        blockers: args.projectTag?.trim() ? [`projectTag:${args.projectTag.trim()}`] : [],
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(mapListSummary(created, todoRepo.getByTaskId(created.id)), null, 2),
          },
        ],
      };
    })
);

server.registerTool(
  'get_list',
  {
    description: 'Get one todo list and its tasks from the current Numex workspace.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      includeCompleted: z.boolean().optional().default(true),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ taskRepo, todoRepo }) => {
      const task = taskRepo.getById(args.listId);
      if (!task) {
        throw new Error(`Todo list not found: ${args.listId}`);
      }

      const todos = todoRepo.getByTaskId(task.id);
      const filtered = args.includeCompleted ? todos : todos.filter((todo) => todo.status !== 'completed');

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ...mapListSummary(task, todos),
                items: filtered.map((todo) => mapTodoItem(todoRepo, todo)),
              },
              null,
              2
            ),
          },
        ],
      };
    })
);

server.registerTool(
  'list_all_lists',
  {
    description: 'List todo lists (Numex tasks) for the current workspace.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      projectTag: z.string().max(250).optional(),
      includeArchived: z.boolean().optional().default(false),
      limit: z.number().min(1).max(500).optional().default(50),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ project, taskRepo, todoRepo }) => {
      let tasks = taskRepo.getByProject(project.id);
      if (!args.includeArchived) {
        tasks = tasks.filter((task) => !isArchivedTask(task));
      }
      if (args.projectTag?.trim()) {
        tasks = tasks.filter((task) => parseProjectTag(task) === args.projectTag?.trim());
      }

      const summaries = tasks
        .slice(0, args.limit)
        .map((task) => mapListSummary(task, todoRepo.getByTaskId(task.id)));

      return {
        content: [{ type: 'text', text: JSON.stringify(summaries, null, 2) }],
      };
    })
);

server.registerTool(
  'delete_list',
  {
    description: 'Archive or permanently delete a todo list.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      permanent: z.boolean().optional().default(false),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, async ({ taskRepo }) => {
      const existing = taskRepo.getById(args.listId);
      if (!existing) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ deleted: false, reason: 'not_found' }) }],
        };
      }

      if (args.permanent) {
        const db = createProjectDatabase(resolveWorkspacePath(args.workspace_path));
        await db.initialize();
        try {
          const raw = db.getDatabase();
          raw.prepare('DELETE FROM tasks WHERE id = ?').run(args.listId);
        } finally {
          db.close();
        }
        return {
          content: [{ type: 'text', text: JSON.stringify({ deleted: true, permanent: true }) }],
        };
      }

      const archived = taskRepo.update(existing.id, { state: 'ARCHIVED' });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ deleted: archived !== null, permanent: false, archived: true }),
          },
        ],
      };
    })
);

server.registerTool(
  'add_task',
  {
    description: 'Add a task to a Numex todo list.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      title: z.string().min(1).max(1000),
      description: z.string().max(5000).optional(),
      priority: z.number().min(1).max(5).optional(),
      estimatedDuration: z.number().min(1).optional(),
      tags: z.array(z.string().max(50)).optional(),
      dependencies: z.array(z.string()).optional(),
      exitCriteria: z.array(z.string().max(500)).optional(),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ taskRepo, todoRepo }) => {
      const list = taskRepo.getById(args.listId);
      if (!list) {
        throw new Error(`Todo list not found: ${args.listId}`);
      }

      const orderIndex = todoRepo.getByTaskId(list.id).length;
      const todo = todoRepo.create({
        taskId: list.id,
        projectId: list.projectId,
        title: args.title,
        description: args.description ?? null,
        priority: numericPriorityToTodoPriority(args.priority),
        orderIndex,
        workspacePath: list.workspacePath,
        metadata: {
          estimatedDuration: args.estimatedDuration,
          tags: args.tags ?? [],
          exitCriteria: buildExitCriteria(args.exitCriteria ?? []),
          implementationNotes: [],
        },
      });

      for (const dependencyId of args.dependencies ?? []) {
        todoRepo.addDependency(todo.id, dependencyId);
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(mapTodoItem(todoRepo, todoRepo.getById(todo.id)!), null, 2) }],
      };
    })
);

server.registerTool(
  'update_task',
  {
    description: 'Update a task inside a Numex todo list.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      taskId: z.string().uuid().or(z.string().min(1)),
      title: z.string().min(1).max(1000).optional(),
      description: z.string().max(5000).optional(),
      estimatedDuration: z.number().min(1).optional(),
      exitCriteria: z.array(z.string().max(500)).optional(),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ todoRepo }) => {
      const existing = todoRepo.getById(args.taskId);
      if (!existing || existing.taskId !== args.listId) {
        throw new Error(`Todo task not found in list: ${args.taskId}`);
      }

      const updated = todoRepo.update(existing.id, {
        title: args.title,
        description: args.description,
        metadata: mergeMetadata(existing, {
          estimatedDuration: args.estimatedDuration,
          exitCriteria:
            args.exitCriteria !== undefined ? buildExitCriteria(args.exitCriteria) : undefined,
        }),
      });

      return {
        content: [{ type: 'text', text: JSON.stringify(mapTodoItem(todoRepo, updated!), null, 2) }],
      };
    })
);

server.registerTool(
  'remove_task',
  {
    description: 'Delete a task from a Numex todo list.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      taskId: z.string().uuid().or(z.string().min(1)),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ todoRepo }) => {
      const existing = todoRepo.getById(args.taskId);
      if (!existing || existing.taskId !== args.listId) {
        throw new Error(`Todo task not found in list: ${args.taskId}`);
      }

      const removed = todoRepo.delete(existing.id);
      return {
        content: [{ type: 'text', text: JSON.stringify({ removed, taskId: args.taskId }) }],
      };
    })
);

server.registerTool(
  'complete_task',
  {
    description: 'Mark a task as completed.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      taskId: z.string().uuid().or(z.string().min(1)),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ todoRepo }) => {
      const existing = todoRepo.getById(args.taskId);
      if (!existing || existing.taskId !== args.listId) {
        throw new Error(`Todo task not found in list: ${args.taskId}`);
      }

      const completed = todoRepo.update(existing.id, { status: 'completed' });
      return {
        content: [{ type: 'text', text: JSON.stringify(mapTodoItem(todoRepo, completed!), null, 2) }],
      };
    })
);

server.registerTool(
  'set_task_priority',
  {
    description: 'Set numeric priority (1-5) for a task.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      taskId: z.string().uuid().or(z.string().min(1)),
      priority: z.number().min(1).max(5),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ todoRepo }) => {
      const existing = todoRepo.getById(args.taskId);
      if (!existing || existing.taskId !== args.listId) {
        throw new Error(`Todo task not found in list: ${args.taskId}`);
      }

      const updated = todoRepo.update(existing.id, {
        priority: numericPriorityToTodoPriority(args.priority),
      });

      return {
        content: [{ type: 'text', text: JSON.stringify(mapTodoItem(todoRepo, updated!), null, 2) }],
      };
    })
);

server.registerTool(
  'add_task_tags',
  {
    description: 'Add tags to a task.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      taskId: z.string().uuid().or(z.string().min(1)),
      tags: z.array(z.string().max(50)).min(1).max(10),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ todoRepo }) => {
      const existing = todoRepo.getById(args.taskId);
      if (!existing || existing.taskId !== args.listId) {
        throw new Error(`Todo task not found in list: ${args.taskId}`);
      }

      const currentMetadata = normalizeMetadata(existing);
      const nextTags = Array.from(new Set([...(currentMetadata.tags ?? []), ...args.tags]));
      const updated = todoRepo.update(existing.id, {
        metadata: mergeMetadata(existing, { tags: nextTags }),
      });

      return {
        content: [{ type: 'text', text: JSON.stringify(mapTodoItem(todoRepo, updated!), null, 2) }],
      };
    })
);

server.registerTool(
  'set_task_dependencies',
  {
    description: 'Replace all dependencies for a task.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      taskId: z.string().uuid().or(z.string().min(1)),
      dependencyIds: z.array(z.string()).max(50),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ todoRepo }) => {
      const existing = todoRepo.getById(args.taskId);
      if (!existing || existing.taskId !== args.listId) {
        throw new Error(`Todo task not found in list: ${args.taskId}`);
      }

      for (const dependency of todoRepo.getDependencies(existing.id)) {
        todoRepo.removeDependency(existing.id, dependency.id);
      }
      for (const dependencyId of args.dependencyIds) {
        todoRepo.addDependency(existing.id, dependencyId);
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(mapTodoItem(todoRepo, todoRepo.getById(existing.id)!), null, 2),
          },
        ],
      };
    })
);

server.registerTool(
  'get_ready_tasks',
  {
    description: 'Get tasks in a list that are ready to work on.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      limit: z.number().min(1).max(50).optional().default(20),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ todoRepo }) => {
      const ready = todoRepo.getReadyTodos(args.listId).slice(0, args.limit);
      return {
        content: [{ type: 'text', text: JSON.stringify(ready.map((todo) => mapTodoItem(todoRepo, todo)), null, 2) }],
      };
    })
);

server.registerTool(
  'set_task_exit_criteria',
  {
    description: 'Replace all exit criteria for a task.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      taskId: z.string().uuid().or(z.string().min(1)),
      exitCriteria: z.array(z.string().max(500)).max(20),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ todoRepo }) => {
      const existing = todoRepo.getById(args.taskId);
      if (!existing || existing.taskId !== args.listId) {
        throw new Error(`Todo task not found in list: ${args.taskId}`);
      }

      const updated = todoRepo.update(existing.id, {
        metadata: mergeMetadata(existing, {
          exitCriteria: buildExitCriteria(args.exitCriteria),
        }),
      });

      return {
        content: [{ type: 'text', text: JSON.stringify(mapTodoItem(todoRepo, updated!), null, 2) }],
      };
    })
);

server.registerTool(
  'update_exit_criteria',
  {
    description: 'Update completion state or notes for one exit criterion.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      taskId: z.string().uuid().or(z.string().min(1)),
      criteriaId: z.string().uuid().or(z.string().min(1)),
      isMet: z.boolean().optional(),
      notes: z.string().max(1000).optional(),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ todoRepo }) => {
      const existing = todoRepo.getById(args.taskId);
      if (!existing || existing.taskId !== args.listId) {
        throw new Error(`Todo task not found in list: ${args.taskId}`);
      }

      const currentMetadata = normalizeMetadata(existing);
      const updatedCriteria = currentMetadata.exitCriteria?.map((criterion) => {
        if (criterion.id !== args.criteriaId) {
          return criterion;
        }
        const nextIsMet = args.isMet ?? criterion.isMet;
        return {
          ...criterion,
          isMet: nextIsMet,
          notes: args.notes ?? criterion.notes,
          metAt: nextIsMet ? new Date().toISOString() : undefined,
        };
      });

      if (!updatedCriteria?.some((criterion) => criterion.id === args.criteriaId)) {
        throw new Error(`Exit criterion not found: ${args.criteriaId}`);
      }

      const updated = todoRepo.update(existing.id, {
        metadata: mergeMetadata(existing, { exitCriteria: updatedCriteria }),
      });

      return {
        content: [{ type: 'text', text: JSON.stringify(mapTodoItem(todoRepo, updated!), null, 2) }],
      };
    })
);

server.registerTool(
  'show_tasks',
  {
    description: 'Display tasks from a list in compact, detailed, or summary form.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      format: z.enum(['compact', 'detailed', 'summary']).optional().default('detailed'),
      groupBy: z.enum(['status', 'priority', 'none']).optional().default('status'),
      includeCompleted: z.boolean().optional().default(true),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ taskRepo, todoRepo }) => {
      const list = taskRepo.getById(args.listId);
      if (!list) {
        throw new Error(`Todo list not found: ${args.listId}`);
      }

      const todos = todoRepo.getByTaskId(list.id);
      const filtered = args.includeCompleted ? todos : todos.filter((todo) => todo.status !== 'completed');

      const renderLine = (todo: Todo): string => {
        const item = mapTodoItem(todoRepo, todo);
        if (args.format === 'summary') {
          return `- ${item.title}`;
        }
        if (args.format === 'compact') {
          return `- [${item.status}] ${item.title} (p${item.priority})`;
        }
        return `- [${item.status}] ${item.title} (priority ${item.priority})${item.description ? `\n  ${item.description}` : ''}`;
      };

      const grouped = new Map<string, Todo[]>();
      if (args.groupBy === 'none') {
        grouped.set('Tasks', filtered);
      } else if (args.groupBy === 'priority') {
        for (const todo of filtered) {
          const key = `Priority ${todoPriorityToNumeric(todo.priority)}`;
          grouped.set(key, [...(grouped.get(key) ?? []), todo]);
        }
      } else {
        for (const todo of filtered) {
          const key = todo.status;
          grouped.set(key, [...(grouped.get(key) ?? []), todo]);
        }
      }

      const sections = Array.from(grouped.entries()).map(
        ([group, items]) => `## ${group}\n${items.map(renderLine).join('\n')}`
      );

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                list: mapListSummary(list, todos),
                rendered: sections.join('\n\n'),
                tasks: filtered.map((todo) => mapTodoItem(todoRepo, todo)),
              },
              null,
              2
            ),
          },
        ],
      };
    })
);

server.registerTool(
  'analyze_task_dependencies',
  {
    description: 'Analyze task dependencies for a list and optionally return a DAG view.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().uuid().or(z.string().min(1)),
      format: z.enum(['analysis', 'dag', 'both']).optional().default('analysis'),
      dagStyle: z.enum(['ascii', 'dot', 'mermaid']).optional().default('ascii'),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, async ({ workspacePath, taskRepo, todoRepo }) => {
      const list = taskRepo.getById(args.listId);
      if (!list) {
        throw new Error(`Todo list not found: ${args.listId}`);
      }

      const todos = todoRepo.getByTaskId(list.id);
      const analysis = {
        listId: list.id,
        totalTasks: todos.length,
        completedTasks: todos.filter((todo) => todo.status === 'completed').length,
        readyTasks: todoRepo.getReadyTodos(list.id).length,
        blockedTasks: todos.filter(
          (todo) => todo.status === 'blocked' || !todoRepo.hasAllDependenciesCompleted(todo.id)
        ).length,
      };

      let dag: string | undefined;
      if (args.format === 'dag' || args.format === 'both') {
        if (args.dagStyle === 'mermaid') {
          dag = await todoVisualizationService.generateMermaidDiagram(workspacePath, list.id);
        } else if (args.dagStyle === 'dot') {
          dag = await todoVisualizationService.generateDotDiagram(workspacePath, list.id);
        } else {
          dag = buildAsciiDag(todoRepo, todos);
        }
      }

      const payload =
        args.format === 'analysis'
          ? analysis
          : args.format === 'dag'
            ? { dagStyle: args.dagStyle, dag }
            : { analysis, dagStyle: args.dagStyle, dag };

      return {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
      };
    })
);

server.registerTool(
  'search_tool',
  {
    description: 'Search and filter Numex todo tasks in the current workspace.',
    inputSchema: z.object({
      workspace_path: workspacePathField,
      listId: z.string().optional(),
      query: z.string().min(1).max(1000).optional(),
      includeCompleted: z.boolean().optional().default(true),
      status: z
        .array(z.enum(['pending', 'in_progress', 'completed', 'blocked', 'cancelled']))
        .optional(),
      priority: z.array(z.number().min(1).max(5)).optional(),
      tags: z.array(z.string()).optional(),
      tagOperator: z.enum(['AND', 'OR']).optional().default('AND'),
      isReady: z.boolean().optional(),
      hasDependencies: z.boolean().optional(),
      isBlocked: z.boolean().optional(),
      includeDependencyInfo: z.boolean().optional().default(false),
      limit: z.number().min(1).max(500).optional().default(50),
      sortBy: z.enum(['relevance', 'priority', 'createdAt', 'updatedAt', 'title']).optional().default('relevance'),
      sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
    }),
  },
  async (args) =>
    withWorkspaceContext(args.workspace_path, ({ project, todoRepo }) => {
      let todos = args.listId
        ? todoRepo.getByTaskId(args.listId)
        : todoRepo.getByProjectId(project.id);

      if (!args.includeCompleted) {
        todos = todos.filter((todo) => todo.status !== 'completed');
      }
      if (args.status?.length) {
        todos = todos.filter((todo) => args.status?.some((status) => taskMatchesStatus(todo, status)));
      }
      if (args.priority?.length) {
        todos = todos.filter((todo) => args.priority?.includes(todoPriorityToNumeric(todo.priority)));
      }
      if (args.tags?.length) {
        todos = todos.filter((todo) => {
          const todoTags = new Set((normalizeMetadata(todo).tags ?? []).map((tag) => tag.toLowerCase()));
          const filters = args.tags!.map((tag) => tag.toLowerCase());
          return args.tagOperator === 'OR'
            ? filters.some((tag) => todoTags.has(tag))
            : filters.every((tag) => todoTags.has(tag));
        });
      }
      if (args.query) {
        const lowered = args.query.toLowerCase();
        todos = todos.filter((todo) => {
          const metadata = normalizeMetadata(todo);
          const haystack = `${todo.title} ${todo.description ?? ''} ${(metadata.tags ?? []).join(' ')}`.toLowerCase();
          return haystack.includes(lowered);
        });
      }
      if (args.hasDependencies !== undefined) {
        todos = todos.filter((todo) => (todoRepo.getDependencies(todo.id).length > 0) === args.hasDependencies);
      }
      if (args.isReady !== undefined) {
        todos = todos.filter((todo) => {
          const ready =
            todo.status !== 'completed' &&
            todo.status !== 'blocked' &&
            todoRepo.hasAllDependenciesCompleted(todo.id);
          return ready === args.isReady;
        });
      }
      if (args.isBlocked !== undefined) {
        todos = todos.filter((todo) => {
          const blocked = todo.status === 'blocked' || !todoRepo.hasAllDependenciesCompleted(todo.id);
          return blocked === args.isBlocked;
        });
      }

      const sorted = sortItemsBy(todos, (left, right) => {
        let base = 0;
        switch (args.sortBy) {
          case 'priority':
            base = todoPriorityToNumeric(left.priority) - todoPriorityToNumeric(right.priority);
            break;
          case 'createdAt':
            base = left.createdAt.getTime() - right.createdAt.getTime();
            break;
          case 'updatedAt':
            base = left.updatedAt.getTime() - right.updatedAt.getTime();
            break;
          case 'title':
            base = left.title.localeCompare(right.title);
            break;
          case 'relevance':
          default:
            base = scoreTodo(left, args.query) - scoreTodo(right, args.query);
            break;
        }
        return args.sortOrder === 'asc' ? base : -base;
      }).slice(0, args.limit);

      const payload = sorted.map((todo) => {
        const mapped = mapTodoItem(todoRepo, todo) as Record<string, unknown>;
        mapped.listId = todo.taskId;
        if (args.includeDependencyInfo) {
          mapped.dependencies = todoRepo.getDependencies(todo.id).map((dependency) => dependency.id);
          mapped.dependents = todoRepo.getDependents(todo.id).map((dependent) => dependent.id);
        }
        return mapped;
      });

      return {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
      };
    })
);

const transport = new StdioServerTransport();
await server.connect(transport);
