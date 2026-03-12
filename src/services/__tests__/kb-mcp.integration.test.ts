/**
 * KB MCP integration: multiple workspaces and CRUD via MCP tools
 * Spawns the real KB MCP server and uses MCP client to call tools.
 */

import * as path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../__tests__/helpers/test-db.js';
import { createTestProject } from '../../__tests__/helpers/test-fixtures.js';
import { knowledgeBaseService } from '../knowledge-base.service.js';

// MCP client: use dynamic import so test can be skipped if SDK not available
type Client = import('@modelcontextprotocol/sdk/client').Client;
type StdioClientTransport = import('@modelcontextprotocol/sdk/client/stdio.js').StdioClientTransport;

async function getMcpClient(): Promise<{ Client: typeof Client; StdioClientTransport: typeof StdioClientTransport }> {
  const clientMod = await import('@modelcontextprotocol/sdk/client/index.js');
  const stdioMod = await import('@modelcontextprotocol/sdk/client/stdio.js');
  return {
    Client: clientMod.Client as typeof Client,
    StdioClientTransport: stdioMod.StdioClientTransport as typeof StdioClientTransport,
  };
}

describe('KB MCP integration (multiple workspaces + CRUD)', () => {
  let workspaceA: string;
  let workspaceB: string;
  let dbA: TestDatabase;
  let dbB: TestDatabase;
  let entryId: string;

  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    workspaceA = await createTestWorkspace(`kb-mcp-a-${suffix}`);
    workspaceB = await createTestWorkspace(`kb-mcp-b-${suffix}`);
    dbA = new TestDatabase(workspaceA, 'mcp-a');
    dbB = new TestDatabase(workspaceB, 'mcp-b');
    const managerA = await dbA.initialize();
    const managerB = await dbB.initialize();

    const projectA = createTestProject(managerA, {
      workspacePath: workspaceA,
      name: 'project-mcp-a',
      id: 'proj-mcp-a',
    });
    const projectB = createTestProject(managerB, {
      workspacePath: workspaceB,
      name: 'project-mcp-b',
      id: 'proj-mcp-b',
    });

    const db = managerA.getDatabase();
    db.prepare(`
      INSERT INTO agents (id, project_id, type, name, capabilities, specializations,
                         file_patterns, file_mappings, labels, prompt_config, limits_config)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'agent-1',
      projectA.id,
      'main',
      'Test Agent',
      JSON.stringify({}),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify({}),
      JSON.stringify({})
    );
    db.prepare(`
      INSERT INTO tasks (id, project_id, title, state, workspace_path)
      VALUES (?, ?, ?, ?, ?)
    `).run('task-1', projectA.id, 'Test Task', 'BACKLOG', workspaceA);

    const db2 = managerB.getDatabase();
    db2.prepare(`
      INSERT INTO agents (id, project_id, type, name, capabilities, specializations,
                         file_patterns, file_mappings, labels, prompt_config, limits_config)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'agent-1',
      projectB.id,
      'main',
      'Test Agent B',
      JSON.stringify({}),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify({}),
      JSON.stringify({})
    );
    db2.prepare(`
      INSERT INTO tasks (id, project_id, title, state, workspace_path)
      VALUES (?, ?, ?, ?, ?)
    `).run('task-1', projectB.id, 'Test Task B', 'BACKLOG', workspaceB);

    managerA.close();
    managerB.close();

    const added = await knowledgeBaseService.addEntry(workspaceA, {
      agentId: 'agent-1',
      contentType: 'documentation',
      content: { title: 'MCP test doc', body: 'Created for MCP integration test' },
    });
    entryId = added.id;
  }, 30000);

  afterEach(async () => {
    await dbA.cleanup();
    await dbB.cleanup();
    await cleanupTestWorkspace(workspaceA);
    await cleanupTestWorkspace(workspaceB);
  }, 30000);

  it('should list entries per workspace: A has one, B has none', async () => {
    const { Client, StdioClientTransport } = await getMcpClient();
    const transport = new StdioClientTransport({
      command: 'npx',
      args: ['tsx', 'scripts/mcp-servers/kb-server.ts'],
      cwd: process.cwd(),
    });
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(transport);

    try {
      const listAResult = await client.callTool({
        name: 'kb_list',
        arguments: { workspace_path: workspaceA },
      });
      const listBResult = await client.callTool({
        name: 'kb_list',
        arguments: { workspace_path: workspaceB },
      });

      const textA = (listAResult.content as any[]).find((c: any) => c.type === 'text')?.text ?? '[]';
      const textB = (listBResult.content as any[]).find((c: any) => c.type === 'text')?.text ?? '[]';
      const entriesA = JSON.parse(textA);
      const entriesB = JSON.parse(textB);

      expect(Array.isArray(entriesA)).toBe(true);
      expect(Array.isArray(entriesB)).toBe(true);
      expect(entriesA.length).toBe(1);
      expect(entriesB.length).toBe(0);
      expect(entriesA[0].id).toBe(entryId);
    } finally {
      await transport.close();
    }
  });

  it('should CRUD via MCP: show, update, delete', async () => {
    const { Client, StdioClientTransport } = await getMcpClient();
    const transport = new StdioClientTransport({
      command: 'npx',
      args: ['tsx', 'scripts/mcp-servers/kb-server.ts'],
      cwd: process.cwd(),
    });
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(transport);

    try {
      const showResult = await client.callTool({
        name: 'kb_show',
        arguments: { workspace_path: workspaceA, entry_id: entryId },
      });
      const showText = (showResult.content as any[]).find((c: any) => c.type === 'text')?.text ?? '{}';
      const entry = JSON.parse(showText);
      expect(entry.id).toBe(entryId);
      expect(entry.content).toMatchObject({ title: 'MCP test doc' });

      const updateResult = await client.callTool({
        name: 'kb_update',
        arguments: {
          workspace_path: workspaceA,
          entry_id: entryId,
          content: { title: 'MCP test doc', body: 'Updated via MCP', updated: true },
        },
      });
      expect((updateResult as any).isError).not.toBe(true);

      const showAfter = await client.callTool({
        name: 'kb_show',
        arguments: { workspace_path: workspaceA, entry_id: entryId },
      });
      const afterText = (showAfter.content as any[]).find((c: any) => c.type === 'text')?.text ?? '{}';
      const afterEntry = JSON.parse(afterText);
      expect((afterEntry.content as any).updated).toBe(true);

      await client.callTool({
        name: 'kb_delete',
        arguments: { workspace_path: workspaceA, entry_id: entryId },
      });

      const listAfter = await client.callTool({
        name: 'kb_list',
        arguments: { workspace_path: workspaceA },
      });
      const listText = (listAfter.content as any[]).find((c: any) => c.type === 'text')?.text ?? '[]';
      const listAfterEntries = JSON.parse(listText);
      expect(listAfterEntries.length).toBe(0);
    } finally {
      await transport.close();
    }
  });

  it('should search via MCP and return only entries from given workspace', async () => {
    const { Client, StdioClientTransport } = await getMcpClient();
    const transport = new StdioClientTransport({
      command: 'npx',
      args: ['tsx', 'scripts/mcp-servers/kb-server.ts'],
      cwd: process.cwd(),
    });
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(transport);

    try {
      const searchA = await client.callTool({
        name: 'kb_search',
        arguments: { workspace_path: workspaceA, query: 'MCP test' },
      });
      const searchB = await client.callTool({
        name: 'kb_search',
        arguments: { workspace_path: workspaceB, query: 'MCP test' },
      });
      const textA = (searchA.content as any[]).find((c: any) => c.type === 'text')?.text ?? '[]';
      const textB = (searchB.content as any[]).find((c: any) => c.type === 'text')?.text ?? '[]';
      const resultsA = JSON.parse(textA);
      const resultsB = JSON.parse(textB);
      expect(Array.isArray(resultsA)).toBe(true);
      expect(Array.isArray(resultsB)).toBe(true);
      expect(resultsA.length).toBe(1);
      expect(resultsB.length).toBe(0);
    } finally {
      await transport.close();
    }
  });

  it('should resolve relative workspace_path via MCP', async () => {
    const relativePath = path.relative(process.cwd(), workspaceA) || '.';
    const { Client, StdioClientTransport } = await getMcpClient();
    const transport = new StdioClientTransport({
      command: 'npx',
      args: ['tsx', 'scripts/mcp-servers/kb-server.ts'],
      cwd: process.cwd(),
    });
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(transport);

    try {
      const listResult = await client.callTool({
        name: 'kb_list',
        arguments: { workspace_path: relativePath },
      });
      const text = (listResult.content as any[]).find((c: any) => c.type === 'text')?.text ?? '[]';
      const entries = JSON.parse(text);
      expect(entries.length).toBe(1);
      expect(entries[0].id).toBe(entryId);
    } finally {
      await transport.close();
    }
  });
});
