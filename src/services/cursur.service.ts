/**
 * Cursur Service
 * Manages Cursur/Cursor config under .cursur/: skills, rules, subagents, commands, and migration.
 */

import { promises as fs } from 'fs';
import * as path from 'path';
import { glob } from 'glob';

const DEFAULT_CURSUR_DIR = '.cursur';

export interface CursurSkillItem {
  name: string;
  path: string;
  description?: string;
  tags?: string;
  when?: string;
}

export interface CursurRuleItem {
  name: string;
  path: string;
  description?: string;
  priority?: number;
  disabled?: boolean;
}

export interface CursurSubagentItem {
  name: string;
  path: string;
  description?: string;
}

export interface CursurCommandItem {
  name: string;
  path: string;
  description?: string;
}

export interface CreateCommandOptions {
  description: string;
  body?: string;
}

export interface CreateSkillOptions {
  description: string;
  body?: string;
  tags?: string;
  when?: string;
}

export interface CreateRuleOptions {
  description: string;
  globs?: string;
  alwaysApply?: boolean;
  body?: string;
  priority?: number;
  disabled?: boolean;
}

export interface CreateSubagentOptions {
  description: string;
  body?: string;
}

export interface MigrateResultItem {
  type: 'rule' | 'command';
  from: string;
  to: string;
}

export interface MigrateToSkillsOptions {
  deleteOriginals?: boolean;
}

export interface MigrateToSkillsResult {
  migrated: MigrateResultItem[];
}

/**
 * Parse YAML frontmatter (first --- ... --- block) into a simple object.
 * Only supports single-line key: value pairs.
 */
function parseFrontmatter(content: string): { frontmatter: Record<string, string | boolean>; body: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, body: content };
  }
  const [, frontStr, body] = match;
  const frontmatter: Record<string, string | boolean> = {};
  for (const line of frontStr.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    let value: string | boolean = trimmed.slice(colonIdx + 1).trim();
    if (value === 'true') value = true;
    else if (value === 'false') value = false;
    else if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1).replace(/\\"/g, '"');
    else if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1).replace(/\\'/g, "'");
    frontmatter[key] = value;
  }
  return { frontmatter, body };
}

/**
 * Extract description and optional fields from rule frontmatter (mdc).
 */
function parseRuleFrontmatter(content: string): {
  description?: string;
  globs?: string;
  alwaysApply?: boolean;
  priority?: number;
  disabled?: boolean;
  body: string;
} {
  const { frontmatter, body } = parseFrontmatter(content);
  const priorityRaw = frontmatter.priority;
  const priority =
    typeof priorityRaw === 'string' && /^-?\d+$/.test(priorityRaw)
      ? parseInt(priorityRaw, 10)
      : typeof priorityRaw === 'number' && Number.isFinite(priorityRaw)
        ? priorityRaw
        : undefined;
  return {
    description: typeof frontmatter.description === 'string' ? frontmatter.description : undefined,
    globs: typeof frontmatter.globs === 'string' ? frontmatter.globs : undefined,
    alwaysApply: frontmatter.alwaysApply === true,
    priority,
    disabled: frontmatter.disabled === true,
    body,
  };
}

export class CursurService {
  /**
   * Resolve .cursur root directory relative to workspace.
   */
  getCursurRoot(workspacePath: string): string {
    const envDir = process.env.CURSUR_DIR;
    const dir = envDir && envDir !== 'undefined' ? envDir : '.cursur';
    return path.join(workspacePath, dir);
  }

  /**
   * List skills: scan .cursur/skills and .cursur/skills-cursor for SKILL.md files.
   */
  async listSkills(workspacePath: string): Promise<CursurSkillItem[]> {
    const root = this.getCursurRoot(workspacePath);
    const items: CursurSkillItem[] = [];
    const patterns = [
      path.join(root, 'skills', '*', 'SKILL.md'),
      path.join(root, 'skills-cursor', '*', 'SKILL.md'),
    ];
    for (const pattern of patterns) {
      const files = await glob(pattern, { windowsPathsNoEscape: true });
      for (const file of files) {
        try {
          const content = await fs.readFile(file, 'utf-8');
          const { frontmatter } = parseFrontmatter(content);
          const name = (typeof frontmatter.name === 'string' ? frontmatter.name : path.basename(path.dirname(file))).replace(/\.md$/i, '');
          const description = typeof frontmatter.description === 'string' ? frontmatter.description : undefined;
          const tags = typeof frontmatter.tags === 'string' ? frontmatter.tags : undefined;
          const when = typeof frontmatter.when === 'string' ? frontmatter.when : undefined;
          items.push({ name, path: file, description, tags, when });
        } catch {
          const name = path.basename(path.dirname(file));
          items.push({ name, path: file });
        }
      }
    }
    return items;
  }

  /**
   * Create a skill directory and SKILL.md with YAML frontmatter and body.
   */
  async createSkill(workspacePath: string, name: string, options: CreateSkillOptions): Promise<string> {
    const root = this.getCursurRoot(workspacePath);
    const skillDir = path.join(root, 'skills', name);
    await fs.mkdir(skillDir, { recursive: true });
    const body = options.body ?? this.getSkillTemplateBody(name, options.description);
    const frontLines = ['---', `name: ${name}`, `description: ${options.description}`];
    if (options.tags != null && options.tags !== '') {
      frontLines.push(this.escapeFrontmatterValue('tags', options.tags));
    }
    if (options.when != null && options.when !== '') {
      frontLines.push(this.escapeFrontmatterValue('when', options.when));
    }
    frontLines.push('---');
    const content = `${frontLines.join('\n')}\n\n${body}`;
    const skillPath = path.join(skillDir, 'SKILL.md');
    await fs.writeFile(skillPath, content, 'utf-8');
    return skillPath;
  }

  private escapeFrontmatterValue(key: string, value: string): string {
    if (/[:[\]\n]/.test(value)) {
      return `${key}: "${value.replace(/"/g, '\\"')}"`;
    }
    return `${key}: ${value}`;
  }

  private getSkillTemplateBody(name: string, description: string): string {
    return `# ${name}

${description}

## Instructions

- Step-by-step instructions for the agent.
- Include when to use this skill.

## Examples

Optional usage examples.
`;
  }

  /**
   * Add a skill from raw markdown content (e.g. from discover or remote fetch).
   * Writes to .cursur/skills/<skillName>/SKILL.md.
   */
  async addSkillFromContent(workspacePath: string, content: string, skillName: string): Promise<string> {
    const root = this.getCursurRoot(workspacePath);
    const skillDir = path.join(root, 'skills', skillName);
    await fs.mkdir(skillDir, { recursive: true });
    const skillPath = path.join(skillDir, 'SKILL.md');
    await fs.writeFile(skillPath, content, 'utf-8');
    return skillPath;
  }

  /**
   * List rules: .cursur/rules/*.mdc.
   */
  async listRules(workspacePath: string): Promise<CursurRuleItem[]> {
    const root = this.getCursurRoot(workspacePath);
    const rulesDir = path.join(root, 'rules');
    const items: CursurRuleItem[] = [];
    try {
      const files = await fs.readdir(rulesDir);
      for (const f of files) {
        if (!f.endsWith('.mdc')) continue;
        const filePath = path.join(rulesDir, f);
        const stat = await fs.stat(filePath);
        if (!stat.isFile()) continue;
        try {
          const content = await fs.readFile(filePath, 'utf-8');
          const parsed = parseRuleFrontmatter(content);
          const name = f.replace(/\.mdc$/i, '');
          items.push({
            name,
            path: filePath,
            description: parsed.description,
            priority: parsed.priority,
            disabled: parsed.disabled,
          });
        } catch {
          items.push({ name: f.replace(/\.mdc$/i, ''), path: filePath });
        }
      }
    } catch (err: unknown) {
      const code = err && typeof err === 'object' && 'code' in err ? (err as NodeJS.ErrnoException).code : undefined;
      if (code !== 'ENOENT') throw err;
    }
    return items;
  }

  /**
   * Add a rule from raw content (e.g. from remote fetch).
   * Writes to .cursur/rules/<name>.mdc.
   */
  async addRuleFromContent(workspacePath: string, content: string, ruleName: string): Promise<string> {
    const root = this.getCursurRoot(workspacePath);
    const rulesDir = path.join(root, 'rules');
    await fs.mkdir(rulesDir, { recursive: true });
    const rulePath = path.join(rulesDir, `${ruleName}.mdc`);
    await fs.writeFile(rulePath, content, 'utf-8');
    return rulePath;
  }

  /**
   * Create a rule file .cursur/rules/<name>.mdc.
   */
  async createRule(workspacePath: string, name: string, options: CreateRuleOptions): Promise<string> {
    const root = this.getCursurRoot(workspacePath);
    const rulesDir = path.join(root, 'rules');
    await fs.mkdir(rulesDir, { recursive: true });
    const body = options.body ?? this.getRuleTemplateBody(name, options.description);
    const frontLines = ['---', `description: ${options.description}`];
    if (options.globs != null) frontLines.push(`globs: ${options.globs}`);
    if (options.alwaysApply != null) frontLines.push(`alwaysApply: ${options.alwaysApply}`);
    if (options.priority != null) frontLines.push(`priority: ${options.priority}`);
    if (options.disabled === true) frontLines.push('disabled: true');
    frontLines.push('---');
    const content = `${frontLines.join('\n')}\n\n${body}`;
    const rulePath = path.join(rulesDir, `${name}.mdc`);
    await fs.writeFile(rulePath, content, 'utf-8');
    return rulePath;
  }

  private getRuleTemplateBody(name: string, description: string): string {
    return `# ${name}

${description}

Add your rule content here...
`;
  }

  /**
   * Get full content of all subagents (name, description, body) for use by subagent orchestration.
   */
  async getSubagentContents(
    workspacePath: string
  ): Promise<Array<{ name: string; description?: string; body: string }>> {
    const items = await this.listSubagents(workspacePath);
    const result: Array<{ name: string; description?: string; body: string }> = [];
    for (const item of items) {
      try {
        const content = await fs.readFile(item.path, 'utf-8');
        const { frontmatter, body } = parseFrontmatter(content);
        const name = typeof frontmatter.name === 'string' ? frontmatter.name : item.name;
        const description = typeof frontmatter.description === 'string' ? frontmatter.description : undefined;
        result.push({ name, description, body: body.trim() });
      } catch {
        // Skip if read fails
      }
    }
    return result;
  }

  /**
   * List subagents: .cursur/agents/*.md.
   */
  async listSubagents(workspacePath: string): Promise<CursurSubagentItem[]> {
    const root = this.getCursurRoot(workspacePath);
    const agentsDir = path.join(root, 'agents');
    const items: CursurSubagentItem[] = [];
    try {
      const files = await fs.readdir(agentsDir);
      for (const f of files) {
        if (!f.endsWith('.md')) continue;
        const filePath = path.join(agentsDir, f);
        const stat = await fs.stat(filePath);
        if (!stat.isFile()) continue;
        try {
          const content = await fs.readFile(filePath, 'utf-8');
          const { frontmatter } = parseFrontmatter(content);
          const name = typeof frontmatter.name === 'string' ? frontmatter.name : f.replace(/\.md$/i, '');
          const description = typeof frontmatter.description === 'string' ? frontmatter.description : undefined;
          items.push({ name, path: filePath, description });
        } catch {
          items.push({ name: f.replace(/\.md$/i, ''), path: filePath });
        }
      }
    } catch (err: unknown) {
      const code = err && typeof err === 'object' && 'code' in err ? (err as NodeJS.ErrnoException).code : undefined;
      if (code !== 'ENOENT') throw err;
    }
    return items;
  }

  /**
   * Create a subagent file .cursur/agents/<name>.md.
   */
  async createSubagent(workspacePath: string, name: string, options: CreateSubagentOptions): Promise<string> {
    const root = this.getCursurRoot(workspacePath);
    const agentsDir = path.join(root, 'agents');
    await fs.mkdir(agentsDir, { recursive: true });
    const body = options.body ?? this.getSubagentTemplateBody(name, options.description);
    const content = `---
name: ${name}
description: ${options.description}
---

${body}`;
    const agentPath = path.join(agentsDir, `${name}.md`);
    await fs.writeFile(agentPath, content, 'utf-8');
    return agentPath;
  }

  private getSubagentTemplateBody(name: string, description: string): string {
    return `You are a specialized agent: ${name}.

When invoked, follow these guidelines:
- Focus on the task at hand
- Provide clear, actionable output
- ${description}
`;
  }

  /**
   * List slash commands: .cursur/commands/*.md (name = filename without .md).
   */
  async listCommands(workspacePath: string): Promise<CursurCommandItem[]> {
    const root = this.getCursurRoot(workspacePath);
    const commandsDir = path.join(root, 'commands');
    const items: CursurCommandItem[] = [];
    try {
      const files = await fs.readdir(commandsDir);
      for (const f of files) {
        if (!f.endsWith('.md')) continue;
        const filePath = path.join(commandsDir, f);
        const stat = await fs.stat(filePath);
        if (!stat.isFile()) continue;
        const name = f.replace(/\.md$/i, '');
        try {
          const content = await fs.readFile(filePath, 'utf-8');
          const { frontmatter } = parseFrontmatter(content);
          const description = typeof frontmatter.description === 'string' ? frontmatter.description : undefined;
          items.push({ name, path: filePath, description });
        } catch {
          items.push({ name, path: filePath });
        }
      }
    } catch (err: unknown) {
      const code = err && typeof err === 'object' && 'code' in err ? (err as NodeJS.ErrnoException).code : undefined;
      if (code !== 'ENOENT') throw err;
    }
    return items;
  }

  /**
   * Create a slash command file .cursur/commands/<name>.md.
   */
  async createCommand(workspacePath: string, name: string, options: CreateCommandOptions): Promise<string> {
    const root = this.getCursurRoot(workspacePath);
    const commandsDir = path.join(root, 'commands');
    await fs.mkdir(commandsDir, { recursive: true });
    const body = options.body ?? this.getCommandTemplateBody(name, options.description);
    const content = `---
name: ${name}
description: ${options.description}
---

${body}`;
    const commandPath = path.join(commandsDir, `${name}.md`);
    await fs.writeFile(commandPath, content, 'utf-8');
    return commandPath;
  }

  private getCommandTemplateBody(name: string, description: string): string {
    return `# ${name}

${description}

## Instructions

- What this slash command does when invoked.
- Step-by-step instructions for the agent.
`;
  }

  /**
   * Migrate "applied intelligently" rules and all commands to .cursur/skills/<name>/SKILL.md.
   * Preserves body content verbatim. Optionally deletes originals.
   */
  async migrateToSkills(
    workspacePath: string,
    options: MigrateToSkillsOptions = {}
  ): Promise<MigrateToSkillsResult> {
    const root = this.getCursurRoot(workspacePath);
    const skillsDir = path.join(root, 'skills');
    const rulesDir = path.join(root, 'rules');
    const commandsDir = path.join(root, 'commands');
    const migrated: MigrateResultItem[] = [];

    await fs.mkdir(skillsDir, { recursive: true });

    // Migrate rules: has description, no globs, no alwaysApply: true
    try {
      const ruleFiles = await fs.readdir(rulesDir);
      for (const f of ruleFiles) {
        if (!f.endsWith('.mdc')) continue;
        const fromPath = path.join(rulesDir, f);
        const content = await fs.readFile(fromPath, 'utf-8');
        const parsed = parseRuleFrontmatter(content);
        if (!parsed.description || parsed.globs || parsed.alwaysApply) continue;
        const skillName = f.replace(/\.mdc$/i, '');
        const skillSubDir = path.join(skillsDir, skillName);
        await fs.mkdir(skillSubDir, { recursive: true });
        const skillContent = `---
name: ${skillName}
description: ${parsed.description}
---

${parsed.body}`;
        const toPath = path.join(skillSubDir, 'SKILL.md');
        await fs.writeFile(toPath, skillContent, 'utf-8');
        migrated.push({ type: 'rule', from: fromPath, to: toPath });
        if (options.deleteOriginals) {
          await fs.unlink(fromPath);
        }
      }
    } catch (err: unknown) {
      const code = err && typeof err === 'object' && 'code' in err ? (err as NodeJS.ErrnoException).code : undefined;
      if (code !== 'ENOENT') throw err;
    }

    // Migrate commands: all .md files; add name, description from first # heading, disable-model-invocation: true
    try {
      const commandFiles = await fs.readdir(commandsDir);
      for (const f of commandFiles) {
        if (!f.endsWith('.md')) continue;
        const fromPath = path.join(commandsDir, f);
        const content = await fs.readFile(fromPath, 'utf-8');
        const firstLine = content.split('\n')[0] ?? '';
        const descMatch = firstLine.match(/^#\s+(.+)$/);
        const description = descMatch ? descMatch[1].trim() : f.replace(/\.md$/i, '');
        const skillName = f.replace(/\.md$/i, '');
        const skillSubDir = path.join(skillsDir, skillName);
        await fs.mkdir(skillSubDir, { recursive: true });
        const skillContent = `---
name: ${skillName}
description: ${description}
disable-model-invocation: true
---

${content}`;
        const toPath = path.join(skillSubDir, 'SKILL.md');
        await fs.writeFile(toPath, skillContent, 'utf-8');
        migrated.push({ type: 'command', from: fromPath, to: toPath });
        if (options.deleteOriginals) {
          await fs.unlink(fromPath);
        }
      }
    } catch (err: unknown) {
      const code = err && typeof err === 'object' && 'code' in err ? (err as NodeJS.ErrnoException).code : undefined;
      if (code !== 'ENOENT') throw err;
    }

    return { migrated };
  }
}

export const cursurService = new CursurService();
