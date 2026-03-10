/**
 * Todo MCP integration: local Numex todo server with multi-workspace routing.
 * Spawns the real MCP server and exercises the main todo tool flows end-to-end.
 */

import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  TestDatabase,
  cleanupTestWorkspace,
  createTestWorkspace,
} from '../../__tests__/helpers/test-db.js';
import { createTestProject } from '../../__tests__/helpers/test-fixtures.js';

type Client = import('@modelcontextprotocol/sdk/client').Client;
type StdioClientTransport =
  import('@modelcontextprotocol/sdk/client/stdio.js').StdioClientTransport;

async function getMcpClient(): Promise<{
  Client: typeof Client;
  StdioClientTransport: typeof StdioClientTransport;
}> {
  const clientMod = await import('@modelcontextprotocol/sdk/client/index.js');
  const stdioMod = await import('@modelcontextprotocol/sdk/client/stdio.js');
  return {
    Client: clientMod.Client as typeof Client,
    StdioClientTransport: stdioMod.StdioClientTransport as typeof StdioClientTransport,
  };
}

function parseTextContent(result: unknown): any {
  const text =
    ((result as any)?.content as any[])?.find((entry: any) => entry.type === 'text')?.text ?? '{}';
  return JSON.parse(text);
}

async function createTodoClient() {
  const { Client, StdioClientTransport } = await getMcpClient();
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/mcp-servers/todo-server.ts'],
    cwd: process.cwd(),
  });
  const client = new Client({ name: 'todo-mcp-test-client', version: '1.0.0' });
  await client.connect(transport);
  return { client, transport };
}

describe('Todo MCP integration (local server + multi-workspace)', () => {
  let workspaceA: string;
  let workspaceB: string;
  let dbA: TestDatabase;
  let dbB: TestDatabase;

  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    workspaceA = await createTestWorkspace(`todo-mcp-a-${suffix}`);
    workspaceB = await createTestWorkspace(`todo-mcp-b-${suffix}`);

    dbA = new TestDatabase(workspaceA, 'todo-mcp-a');
    dbB = new TestDatabase(workspaceB, 'todo-mcp-b');

    const managerA = await dbA.initialize();
    const managerB = await dbB.initialize();

    createTestProject(managerA, {
      workspacePath: workspaceA,
      name: 'todo-mcp-project-a',
      id: 'todo-mcp-project-a',
      githubRepo: 'test/todo-mcp-a',
    });
    createTestProject(managerB, {
      workspacePath: workspaceB,
      name: 'todo-mcp-project-b',
      id: 'todo-mcp-project-b',
      githubRepo: 'test/todo-mcp-b',
    });

    managerA.close();
    managerB.close();
  });

  afterEach(async () => {
    await dbA.cleanup();
    await dbB.cleanup();
    await cleanupTestWorkspace(workspaceA);
    await cleanupTestWorkspace(workspaceB);
  });

  it('should create lists per workspace and keep them isolated', async () => {
    const { client, transport } = await createTodoClient();

    try {
      const listA = parseTextContent(
        await client.callTool({
          name: 'create_list',
          arguments: {
            workspace_path: workspaceA,
            title: 'Workspace A List',
            description: 'A scoped list',
            projectTag: 'alpha',
          },
        })
      );
      const listB = parseTextContent(
        await client.callTool({
          name: 'create_list',
          arguments: {
            workspace_path: workspaceB,
            title: 'Workspace B List',
            description: 'B scoped list',
            projectTag: 'beta',
          },
        })
      );

      const listsA = parseTextContent(
        await client.callTool({
          name: 'list_all_lists',
          arguments: { workspace_path: workspaceA },
        })
      );
      const listsB = parseTextContent(
        await client.callTool({
          name: 'list_all_lists',
          arguments: { workspace_path: workspaceB },
        })
      );

      const relativeWorkspaceA = path.relative(process.cwd(), workspaceA) || '.';
      const listsARelative = parseTextContent(
        await client.callTool({
          name: 'list_all_lists',
          arguments: { workspace_path: relativeWorkspaceA },
        })
      );

      expect(listA.title).toBe('Workspace A List');
      expect(listB.title).toBe('Workspace B List');
      expect(listsA).toHaveLength(1);
      expect(listsB).toHaveLength(1);
      expect(listsA[0].id).toBe(listA.id);
      expect(listsB[0].id).toBe(listB.id);
      expect(listsA[0].title).toBe('Workspace A List');
      expect(listsB[0].title).toBe('Workspace B List');
      expect(listsARelative[0].id).toBe(listA.id);
    } finally {
      await transport.close();
    }
  });

  it('should create, update, tag, reprioritize, complete, and archive todos through MCP', async () => {
    const { client, transport } = await createTodoClient();

    try {
      const list = parseTextContent(
        await client.callTool({
          name: 'create_list',
          arguments: {
            workspace_path: workspaceA,
            title: 'Execution List',
            description: 'Used for CRUD flow',
            projectTag: 'crud',
          },
        })
      );

      const createdTask = parseTextContent(
        await client.callTool({
          name: 'add_task',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            title: 'Initial task',
            description: 'Create initial todo',
            priority: 4,
            estimatedDuration: 60,
            tags: ['backend'],
            exitCriteria: ['Build passes'],
          },
        })
      );

      const updatedTask = parseTextContent(
        await client.callTool({
          name: 'update_task',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            taskId: createdTask.id,
            title: 'Refined task',
            description: 'Updated description',
            estimatedDuration: 90,
            exitCriteria: ['Build passes', 'Tests pass'],
          },
        })
      );

      const reprioritizedTask = parseTextContent(
        await client.callTool({
          name: 'set_task_priority',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            taskId: createdTask.id,
            priority: 5,
          },
        })
      );

      const taggedTask = parseTextContent(
        await client.callTool({
          name: 'add_task_tags',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            taskId: createdTask.id,
            tags: ['api', 'urgent'],
          },
        })
      );

      const completedTask = parseTextContent(
        await client.callTool({
          name: 'complete_task',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            taskId: createdTask.id,
          },
        })
      );

      const listAfter = parseTextContent(
        await client.callTool({
          name: 'get_list',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            includeCompleted: true,
          },
        })
      );

      await client.callTool({
        name: 'delete_list',
        arguments: {
          workspace_path: workspaceA,
          listId: list.id,
          permanent: false,
        },
      });

      const visibleLists = parseTextContent(
        await client.callTool({
          name: 'list_all_lists',
          arguments: {
            workspace_path: workspaceA,
            includeArchived: false,
          },
        })
      );
      const archivedLists = parseTextContent(
        await client.callTool({
          name: 'list_all_lists',
          arguments: {
            workspace_path: workspaceA,
            includeArchived: true,
          },
        })
      );

      expect(updatedTask.title).toBe('Refined task');
      expect(updatedTask.description).toBe('Updated description');
      expect(updatedTask.estimatedDuration).toBe(90);
      expect(updatedTask.exitCriteria).toHaveLength(2);
      expect(reprioritizedTask.priority).toBe(5);
      expect(taggedTask.tags).toEqual(expect.arrayContaining(['backend', 'api', 'urgent']));
      expect(completedTask.status).toBe('completed');
      expect(completedTask.completedAt).not.toBeNull();
      expect(listAfter.items).toHaveLength(1);
      expect(listAfter.items[0].title).toBe('Refined task');
      expect(listAfter.items[0].status).toBe('completed');
      expect(visibleLists).toHaveLength(0);
      expect(archivedLists).toHaveLength(1);
      expect(archivedLists[0].archived).toBe(true);
    } finally {
      await transport.close();
    }
  });

  it('should enforce dependencies and expose ready tasks plus dependency analysis', async () => {
    const { client, transport } = await createTodoClient();

    try {
      const list = parseTextContent(
        await client.callTool({
          name: 'create_list',
          arguments: {
            workspace_path: workspaceA,
            title: 'Dependency List',
          },
        })
      );

      const task1 = parseTextContent(
        await client.callTool({
          name: 'add_task',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            title: 'Prepare database',
            priority: 4,
          },
        })
      );
      const task2 = parseTextContent(
        await client.callTool({
          name: 'add_task',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            title: 'Ship API endpoint',
            priority: 3,
          },
        })
      );

      await client.callTool({
        name: 'set_task_dependencies',
        arguments: {
          workspace_path: workspaceA,
          listId: list.id,
          taskId: task2.id,
          dependencyIds: [task1.id],
        },
      });

      const readyBefore = parseTextContent(
        await client.callTool({
          name: 'get_ready_tasks',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
          },
        })
      );

      await client.callTool({
        name: 'complete_task',
        arguments: {
          workspace_path: workspaceA,
          listId: list.id,
          taskId: task1.id,
        },
      });

      const readyAfter = parseTextContent(
        await client.callTool({
          name: 'get_ready_tasks',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
          },
        })
      );

      const analysis = parseTextContent(
        await client.callTool({
          name: 'analyze_task_dependencies',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            format: 'both',
            dagStyle: 'ascii',
          },
        })
      );

      expect(readyBefore).toHaveLength(1);
      expect(readyBefore[0].id).toBe(task1.id);
      expect(readyAfter).toHaveLength(1);
      expect(readyAfter[0].id).toBe(task2.id);
      expect(analysis.analysis.totalTasks).toBe(2);
      expect(analysis.analysis.completedTasks).toBe(1);
      expect(analysis.analysis.readyTasks).toBe(1);
      expect(analysis.dag).toContain('Ship API endpoint');
      expect(analysis.dag).toContain('depends on: Prepare database');
    } finally {
      await transport.close();
    }
  });

  it('should search, render, and update exit criteria metadata for a specific list', async () => {
    const { client, transport } = await createTodoClient();

    try {
      const list = parseTextContent(
        await client.callTool({
          name: 'create_list',
          arguments: {
            workspace_path: workspaceA,
            title: 'Searchable List',
          },
        })
      );

      const bugTask = parseTextContent(
        await client.callTool({
          name: 'add_task',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            title: 'Fix API bug',
            description: 'Investigate 500 error',
            tags: ['bug', 'api'],
            priority: 4,
            exitCriteria: ['Error is fixed'],
          },
        })
      );
      await client.callTool({
        name: 'add_task',
        arguments: {
          workspace_path: workspaceA,
          listId: list.id,
          title: 'Write docs',
          description: 'Add usage docs',
          tags: ['docs'],
          priority: 2,
        },
      });

      const searchResults = parseTextContent(
        await client.callTool({
          name: 'search_tool',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            query: 'API bug',
            tags: ['bug'],
            includeDependencyInfo: true,
          },
        })
      );

      await client.callTool({
        name: 'update_exit_criteria',
        arguments: {
          workspace_path: workspaceA,
          listId: list.id,
          taskId: bugTask.id,
          criteriaId: bugTask.exitCriteria[0].id,
          isMet: true,
          notes: 'Verified in integration test',
        },
      });

      const listAfterCriteriaUpdate = parseTextContent(
        await client.callTool({
          name: 'get_list',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            includeCompleted: true,
          },
        })
      );

      const rendered = parseTextContent(
        await client.callTool({
          name: 'show_tasks',
          arguments: {
            workspace_path: workspaceA,
            listId: list.id,
            format: 'compact',
            groupBy: 'status',
          },
        })
      );

      expect(searchResults).toHaveLength(1);
      expect(searchResults[0].title).toBe('Fix API bug');
      expect(searchResults[0].tags).toEqual(expect.arrayContaining(['bug', 'api']));
      expect(searchResults[0].listId).toBe(list.id);
      expect(listAfterCriteriaUpdate.items[0].exitCriteria[0].isMet).toBe(true);
      expect(listAfterCriteriaUpdate.items[0].exitCriteria[0].notes).toBe(
        'Verified in integration test'
      );
      expect(rendered.rendered).toContain('[pending] Fix API bug');
      expect(rendered.rendered).toContain('[pending] Write docs');
    } finally {
      await transport.close();
    }
  });
});
