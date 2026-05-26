#!/usr/bin/env npx tsx
/**
 * Designer MCP Server (v2)
 * Exposes design tools so agents can list, create, show, update, delete, refine,
 * review, generate brand kits, UI components, and export designs.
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
    version: '2.0.0',
  },
  {
    capabilities: {},
  }
);

// ---------- design_list ----------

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

// ---------- design_create ----------

server.registerTool(
  'design_create',
  {
    description:
      'Create a design. For type=logo: set use_ai=true for AI-generated professional logos, or omit for fast template. For type=branding: generates brand kit (colors, typography, tokens). For type=ui: generates UI components.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path (default: WORKSPACE_PATH env or cwd)'),
      id: z.string().optional().describe('Optional design id; if provided and already exists, error'),
      type: z.enum(['logo', 'branding', 'ui']).describe('Design type'),
      text: z.string().optional().describe('Logo text / brand name'),
      shape: z.enum(['circle', 'square', 'rounded']).optional().describe('Shape for template logo'),
      primary_color: z.string().optional().describe('Primary color hex'),
      secondary_color: z.string().optional().describe('Secondary color hex'),
      width: z.number().optional().describe('Canvas width in pixels'),
      height: z.number().optional().describe('Canvas height in pixels'),
      use_ai: z.boolean().optional().describe('Use AI agent for generation (default: auto-detect from style/industry/mood)'),
      style: z.string().optional().describe('Logo style: minimalist, bold, playful, corporate, retro, geometric, organic'),
      industry: z.string().optional().describe('Industry: fintech, SaaS, e-commerce, health, education, etc.'),
      mood: z.string().optional().describe('Mood/tone: professional, friendly, elegant, energetic'),
      complexity: z.string().optional().describe('Complexity: simple-icon, wordmark, icon+text, monogram'),
      tone: z.string().optional().describe('Brand tone (for branding type)'),
      audience: z.string().optional().describe('Target audience (for branding type)'),
      component_type: z.string().optional().describe('UI component type: button, card, input, form, modal, navigation, layout, hero, footer'),
      framework: z.string().optional().describe('Framework: react, vue, nextjs, svelte, html'),
      css_framework: z.string().optional().describe('CSS framework: tailwind, css-modules, plain'),
      component_description: z.string().optional().describe('Description of the UI component to generate'),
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
        use_ai: args.use_ai,
        style: args.style,
        industry: args.industry,
        mood: args.mood,
        complexity: args.complexity,
        tone: args.tone,
        audience: args.audience,
        component_type: args.component_type,
        framework: args.framework,
        css_framework: args.css_framework,
        component_description: args.component_description,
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

// ---------- design_show ----------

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

// ---------- design_update ----------

server.registerTool(
  'design_update',
  {
    description:
      'Update a design. Merge provided params with existing; when logo/branding params are provided, re-run generation. Use feedback field for AI-powered iterative refinement.',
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
      use_ai: z.boolean().optional(),
      style: z.string().optional(),
      industry: z.string().optional(),
      mood: z.string().optional(),
      complexity: z.string().optional(),
      feedback: z.string().optional().describe('Natural language feedback for AI refinement (e.g. "make it more modern")'),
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
      use_ai: args.use_ai,
      style: args.style,
      industry: args.industry,
      mood: args.mood,
      complexity: args.complexity,
      feedback: args.feedback,
    };
    try {
      const updated = await designService.update(workspacePath, designId, patch);
      if (!updated) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: 'Design not found', id: designId }) }],
          isError: true,
        };
      }
      return { content: [{ type: 'text', text: JSON.stringify(updated, null, 2) }] };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: msg }) }],
        isError: true,
      };
    }
  }
);

// ---------- design_delete ----------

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

// ---------- design_refine ----------

server.registerTool(
  'design_refine',
  {
    description: 'Refine an existing logo design using natural language feedback. The AI re-generates the SVG based on your instructions while preserving the overall identity.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path'),
      design_id: z.string().describe('Design ID of the logo to refine'),
      feedback: z.string().describe('What to change, e.g. "make it more modern", "use warmer colors", "simplify the icon"'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    try {
      const updated = await designService.update(workspacePath, args.design_id, {
        feedback: args.feedback,
      });
      if (!updated) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: 'Design not found', id: args.design_id }) }],
          isError: true,
        };
      }
      return { content: [{ type: 'text', text: JSON.stringify(updated, null, 2) }] };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: msg }) }],
        isError: true,
      };
    }
  }
);

// ---------- design_review ----------

server.registerTool(
  'design_review',
  {
    description: 'Get AI-powered UX critique for a design. Returns structured feedback on visual hierarchy, color harmony, typography, scalability, accessibility, and suggestions.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path'),
      design_id: z.string().describe('Design ID to review'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    try {
      const review = await designService.review(workspacePath, args.design_id);
      return { content: [{ type: 'text', text: JSON.stringify(review, null, 2) }] };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: msg }) }],
        isError: true,
      };
    }
  }
);

// ---------- design_brand_kit ----------

server.registerTool(
  'design_brand_kit',
  {
    description: 'Generate a complete brand kit: color palette (with color theory), typography system, spacing scale, border radius, and logo usage guidelines. Outputs brand-kit.json, design-tokens.css, and tailwind.theme.js.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path'),
      id: z.string().optional().describe('Optional design id'),
      industry: z.string().optional().describe('Industry: fintech, SaaS, e-commerce, health, education'),
      tone: z.string().optional().describe('Brand tone: professional, friendly, elegant, energetic'),
      audience: z.string().optional().describe('Target audience: developers, consumers, enterprise, general'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    try {
      const created = await designService.create(workspacePath, {
        id: args.id,
        type: 'branding',
        industry: args.industry,
        tone: args.tone,
        audience: args.audience,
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

// ---------- design_ui_component ----------

server.registerTool(
  'design_ui_component',
  {
    description: 'Generate a UI component (React/Tailwind, Vue, or HTML) for the project. Auto-detects tech stack from workspace. Outputs component code under .numex/designs/<id>/components/.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path'),
      id: z.string().optional().describe('Optional design id'),
      component_type: z.string().describe('Component type: button, card, input, form, modal, navigation, layout, hero, footer, sidebar'),
      framework: z.string().optional().describe('Framework override: react, vue, nextjs, svelte, html (auto-detected if omitted)'),
      css_framework: z.string().optional().describe('CSS framework: tailwind, css-modules, plain (auto-detected if omitted)'),
      description: z.string().optional().describe('Description of the component to generate'),
      brand_colors: z.array(z.string()).optional().describe('Brand colors to use in the component'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    try {
      const created = await designService.create(workspacePath, {
        id: args.id,
        type: 'ui',
        component_type: args.component_type,
        framework: args.framework,
        css_framework: args.css_framework,
        component_description: args.description,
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

// ---------- design_export ----------

server.registerTool(
  'design_export',
  {
    description: 'Export a design SVG to PNG or ICO format at specified sizes. Requires @resvg/resvg-js and sharp packages.',
    inputSchema: z.object({
      workspace_path: z.string().optional().describe('Workspace path'),
      design_id: z.string().describe('Design ID to export'),
      format: z.enum(['png', 'ico', 'favicon-set', 'social-media']).describe('Export format'),
      width: z.number().optional().describe('Width in pixels (for png)'),
      height: z.number().optional().describe('Height in pixels (for png)'),
    }),
  },
  async (args) => {
    const workspacePath = resolveWorkspacePath(args.workspace_path);
    await validateWorkspace(workspacePath);
    try {
      const { exportDesign } = await import('../../src/services/design-export.js');
      const result = await exportDesign(workspacePath, args.design_id, {
        format: args.format,
        width: args.width,
        height: args.height,
      });
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: msg }) }],
        isError: true,
      };
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
