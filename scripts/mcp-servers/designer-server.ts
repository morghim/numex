#!/usr/bin/env npx tsx
/**
 * Designer MCP Server
 * Exposes design tools so agents can list, create, show, update, and delete designs
 * (logo, branding, ui) under workspace/.numex/designs/.
 * Run from repo root: npx tsx scripts/mcp-servers/designer-server.ts
 */

import * as path from 'path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { designService, ensureWorkspaceValid } from '../../src/services/design.service.js';
import type { DesignType } from '../../src/services/design.service.types.js';

function resolveWorkspacePath(workspacePath: string | undefined): string {
  const raw = workspacePath?.trim() || process.env.WORKSPACE_PATH || process.cwd();
  return path.normalize(path.resolve(raw));
}

async function validateWorkspace(workspacePath: string): Promise<void> {
  try {
    await ensureWorkspaceValid(workspacePath);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(msg);
  }
}

const server = new McpServer(
  {
    name: 'designer',
    version: '1.0.0',
  },
  {
    capabilities: {},
  }
);

server.registerTool(
  'design_list',
  {
    description:
      'List designs for a workspace. Optionally filter by type (logo|branding|ui) and limit.',
    inputSchema: z.object({
      workspace_path: z
        .string()
        .optional()
        .describe('Absolute or relative path to the project workspace (default: WORKSPACE_PATH env or cwd)'),
      type: z
        .enum(['logo', 'branding', 'ui'])
        .optional()
        .describe('Filter by design type'),
      limit: z.number().optional().describe('Max entries to return (default 50)'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    const list = await designService.list(workspacePath, args.type as DesignType | undefined, args.limit);
    return { content: [{ type: 'text', text: JSON.stringify(list, null, 2) }] };
  }
);

server.registerTool(
  'design_create',
  {
    description:
      'Create a design. design_id is server-generated unless id is provided; if id exists, returns error. For type=logo accepts: text?, shape? (circle|square|rounded), primary_color?, secondary_color?, width?, height?.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      id: z.string().optional().describe('Optional design id; if provided and already exists, error'),
      type: z.enum(['logo', 'branding', 'ui']).describe('Design type'),
      text: z.string().optional(),
      shape: z.enum(['circle', 'square', 'rounded']).optional(),
      primary_color: z.string().optional(),
      secondary_color: z.string().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    try {
      const created = await designService.create(workspacePath, {
        id: args.id,
        type: args.type as DesignType,
        text: args.text,
        shape: args.shape,
        primary_color: args.primary_color,
        secondary_color: args.secondary_color,
        width: args.width,
        height: args.height,
      });
      return { content: [{ type: 'text', text: JSON.stringify(created, null, 2) }] };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: msg }) }],
        isError: true,
      };
    }
  }
);

server.registerTool(
  'design_show',
  {
    description: 'Get a single design by design_id.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      design_id: z.string().describe('Design ID'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    const design = await designService.get(workspacePath, args.design_id);
    if (!design) {
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: 'Design not found', id: args.design_id }) }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: JSON.stringify(design, null, 2) }] };
  }
);

server.registerTool(
  'design_update',
  {
    description:
      'Update a design. Merge provided params with existing; when any logo/branding param is provided, re-run generation.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      design_id: z.string().describe('Design ID'),
      type: z.enum(['logo', 'branding', 'ui']).optional(),
      text: z.string().optional(),
      shape: z.enum(['circle', 'square', 'rounded']).optional(),
      primary_color: z.string().optional(),
      secondary_color: z.string().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    const designId = args.design_id;
    const patch = {
      type: args.type,
      text: args.text,
      shape: args.shape,
      primary_color: args.primary_color,
      secondary_color: args.secondary_color,
      width: args.width,
      height: args.height,
    };
    const updated = await designService.update(workspacePath, designId, patch);
    if (!updated) {
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: 'Design not found', id: designId }) }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: JSON.stringify(updated, null, 2) }] };
  }
);

server.registerTool(
  'design_delete',
  {
    description: 'Delete a design (metadata and all artifact files). Idempotent: success if design_id already missing.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      design_id: z.string().describe('Design ID to delete'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    const result = await designService.delete(workspacePath, args.design_id);
    return { content: [{ type: 'text', text: JSON.stringify(result) }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
