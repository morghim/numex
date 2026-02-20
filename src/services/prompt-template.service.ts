/**
 * Prompt Template Service
 * Store versioned templates with placeholders (e.g. {{taskTitle}}, {{workspacePath}}).
 * Resolve templates for runs and optionally log which template + token count for A/B tuning.
 */

import { logger } from '../utils/logger.js';
import { countTokens } from '../utils/token-budget.js';

export interface PromptTemplate {
  id: string;
  name: string;
  version: string;
  body: string;
  createdAt: string;
}

export interface ResolveTemplateResult {
  prompt: string;
  promptTokens: number;
  templateId: string;
  templateName: string;
  templateVersion: string;
}

const store = new Map<string, PromptTemplate>();

function templateKey(name: string, version?: string): string {
  return version ? `${name}@${version}` : name;
}

/**
 * Register a template (in-memory). Use version for A/B (e.g. "v1", "v2").
 */
export function registerTemplate(template: Omit<PromptTemplate, 'id' | 'createdAt'>): PromptTemplate {
  const id = `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const created: PromptTemplate = {
    ...template,
    id,
    createdAt: new Date().toISOString(),
  };
  store.set(templateKey(template.name, template.version), created);
  logger.info(`📝 Prompt template registered: ${template.name}@${template.version}`);
  return created;
}

/**
 * Get a template by name and optional version. If version omitted, returns latest by createdAt.
 */
export function getTemplate(name: string, version?: string): PromptTemplate | null {
  if (version) {
    return store.get(templateKey(name, version)) ?? null;
  }
  const candidates = [...store.values()].filter((t) => t.name === name);
  if (candidates.length === 0) return null;
  candidates.sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
      b.version.localeCompare(a.version)
  );
  return candidates[0];
}

/**
 * Fill placeholders in template body. Placeholders are {{key}}; data keys are case-sensitive.
 */
export function fillPlaceholders(body: string, data: Record<string, string | number | undefined>): string {
  let out = body;
  for (const [key, value] of Object.entries(data)) {
    const placeholder = `{{${key}}}`;
    out = out.split(placeholder).join(String(value ?? ''));
  }
  return out;
}

/**
 * Resolve a template by name (and optional version) with data. Returns filled prompt and token count for logging.
 */
export function resolveTemplate(
  name: string,
  data: Record<string, string | number | undefined>,
  version?: string
): ResolveTemplateResult | null {
  const template = getTemplate(name, version);
  if (!template) return null;
  const prompt = fillPlaceholders(template.body, data);
  const promptTokens = countTokens(prompt);
  logger.info(`📐 Template resolved: ${template.name}@${template.version} (~${promptTokens} tokens)`);
  return {
    prompt,
    promptTokens,
    templateId: template.id,
    templateName: template.name,
    templateVersion: template.version,
  };
}

/**
 * List all registered templates (for admin/experiments).
 */
export function listTemplates(): PromptTemplate[] {
  return [...store.values()];
}

/**
 * Clear all templates (e.g. tests).
 */
export function clearTemplates(): void {
  store.clear();
}

/**
 * Register default templates for planning/coding (optional; call at startup when promptTemplatesEnabled).
 */
export function registerDefaultTemplates(): void {
  registerTemplate({
    name: 'planning',
    version: 'v1',
    body: `You are planning the next steps for this task.

Task: {{taskTitle}}
Workspace: {{workspacePath}}

{{taskDescription}}

Output a concise plan (bullets or numbered steps).`,
  });
  registerTemplate({
    name: 'coding',
    version: 'v1',
    body: `Task: {{taskTitle}}
Workspace: {{workspacePath}}

{{taskDescription}}

{{todos}}

Work only inside the workspace. Use the MCP todo server to update task status.`,
  });
}
