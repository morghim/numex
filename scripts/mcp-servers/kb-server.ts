#!/usr/bin/env npx tsx
/**
 * Knowledge Base MCP Server
 * Exposes KB read/write tools so agents can list, search, show, delete, and update entries.
 * Run from repo root: npx tsx scripts/mcp-servers/kb-server.ts
 * Configure in Cursor/agent MCP settings with command and args pointing to this script.
 */

import * as path from 'path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

async function getKbService() {
  const { knowledgeBaseService } = await import('../../src/services/knowledge-base.service.js');
  return knowledgeBaseService;
}

/** Resolve workspace_path to canonical absolute form; default to WORKSPACE_PATH env or cwd when missing. */
function resolveWorkspacePath(workspacePath: string | undefined): string {
  const raw = workspacePath?.trim() || process.env.WORKSPACE_PATH || process.cwd();
  return path.normalize(path.resolve(raw));
}

const server = new McpServer(
  {
    name: 'knowledge-base',
    version: '1.0.0',
  },
  {
    capabilities: {},
  }
);

server.registerTool(
  'kb_list',
  {
    description: 'List knowledge base entries for a workspace. Optionally filter by content type (api, component, test, decision, documentation, other).',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Absolute or relative path to the project workspace (default: WORKSPACE_PATH env or cwd)'),
      type: z.string().optional().describe('Filter by content type'),
      limit: z.number().optional().describe('Max entries to return (default 50)'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    const kb = await getKbService();
    const entries = await kb.getEntriesByProject(workspacePath, args.type);
    const limited = (args.limit ? entries.slice(0, args.limit) : entries).map((e) => ({
      id: e.id,
      contentType: e.contentType,
      taskId: e.taskId,
      agentId: e.agentId,
      createdAt: e.createdAt.toISOString(),
      contentPreview: (typeof e.content === 'string' ? e.content : JSON.stringify(e.content)).slice(0, 200),
    }));
    return { content: [{ type: 'text', text: JSON.stringify(limited, null, 2) }] };
  }
);

server.registerTool(
  'kb_search',
  {
    description: 'Search knowledge base by text (LIKE query on content and metadata).',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      query: z.string().describe('Search query'),
      type: z.string().optional(),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    const kb = await getKbService();
    const entries = await kb.searchEntries(workspacePath, args.query, args.type);
    return { content: [{ type: 'text', text: JSON.stringify(entries, null, 2) }] };
  }
);

server.registerTool(
  'kb_semantic_search',
  {
    description: 'Semantic search (vector similarity). Natural language query.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      query: z.string().describe('Natural language query'),
      type: z.string().optional(),
      limit: z.number().optional().describe('Max results (default 10)'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    const kb = await getKbService();
    const entries = await kb.semanticSearch(
      workspacePath,
      args.query,
      args.type,
      args.limit ?? 10
    );
    return { content: [{ type: 'text', text: JSON.stringify(entries, null, 2) }] };
  }
);

server.registerTool(
  'kb_show',
  {
    description: 'Get a single knowledge base entry by ID.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      entry_id: z.string().describe('Knowledge base entry ID'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    const kb = await getKbService();
    const entry = await kb.getEntry(workspacePath, args.entry_id);
    if (!entry) {
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'Entry not found', id: args.entry_id }) }], isError: true };
    }
    return { content: [{ type: 'text', text: JSON.stringify(entry, null, 2) }] };
  }
);

server.registerTool(
  'kb_delete',
  {
    description: 'Delete a knowledge base entry by ID.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      entry_id: z.string().describe('Entry ID to delete'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    const kb = await getKbService();
    await kb.deleteEntry(workspacePath, args.entry_id);
    return { content: [{ type: 'text', text: JSON.stringify({ deleted: args.entry_id }) }] };
  }
);

server.registerTool(
  'kb_update',
  {
    description: 'Update an existing knowledge base entry (partial update). Only provided fields are applied.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      entry_id: z.string().describe('Entry ID to update'),
      content: z.record(z.unknown()).optional().describe('New or merged content (JSON object)'),
      metadata: z.record(z.unknown()).nullable().optional(),
      content_type: z.enum(['api', 'component', 'test', 'decision', 'documentation', 'other']).optional(),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    const kb = await getKbService();
    const updated = await kb.updateEntry(workspacePath, args.entry_id, {
      content: args.content,
      metadata: args.metadata,
      contentType: args.content_type,
    });
    if (!updated) {
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'Entry not found or update failed', id: args.entry_id }) }], isError: true };
    }
    return { content: [{ type: 'text', text: JSON.stringify(updated, null, 2) }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
