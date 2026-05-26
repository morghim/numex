/**
 * Skill Service
 * Manages skill discovery, parsing, and application
 */

import { promises as fs } from 'fs';
import { logger } from '../utils/logger.js';
import * as path from 'path';
import { glob } from 'glob';

export interface SkillDefinition {
  name: string;
  description: string;
  commands?: string[];
  scripts?: string[];
  instructions: string[];
  triggers?: string[];
  preconditions?: string[];
  steps?: string[];
  validation?: string[];
  metrics?: {
    passRate?: number;
    cycleTimeMs?: number;
    regressionRate?: number;
    [key: string]: unknown;
  };
  taskTypes?: string[];
  filePatterns?: string[];
  frameworks?: string[];
  version?: number;
}

export interface SkillMatch {
  skill: SkillDefinition;
  score: number;
  reasons: string[];
}

export interface SkillValidationResult {
  valid: boolean;
  errors: string[];
}

export class SkillService {
  private skillsDir: string;

  constructor(skillsDir?: string) {
    this.skillsDir = skillsDir || process.env.SKILLS_DIR || '.opencode/skills';
  }

  /**
   * Validate parsed skill definition (name, description, structure).
   * Use before adding a skill or in `skill validate` command.
   */
  validateSkillDefinition(parsed: SkillDefinition | null): SkillValidationResult {
    if (!parsed) {
      return { valid: false, errors: ['Failed to parse skill content.'] };
    }
    const errors: string[] = [];
    if (!parsed.name || !String(parsed.name).trim()) {
      errors.push('Skill must have a non-empty name (e.g. first # heading or frontmatter).');
    }
    if (!parsed.description || !String(parsed.description).trim()) {
      errors.push('Skill should have a description (recommended for discovery).');
    }
    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Discover skills in workspace by scanning for SKILL.md files
   */
  async discoverSkills(workspacePath: string): Promise<SkillDefinition[]> {
    const skills: SkillDefinition[] = [];
    const skillPattern = path.join(workspacePath, '**', 'SKILL.md');

    try {
      const skillFiles = await glob(skillPattern, {
        ignore: ['**/node_modules/**', '**/.git/**'],
        dot: true, // match .opencode/skills/**/SKILL.md
      });

      for (const skillFile of skillFiles) {
        try {
          const skill = await this.parseSkillFile(skillFile);
          if (skill) {
            skills.push(skill);
          }
        } catch (error: any) {
          logger.warn(`Failed to parse skill file ${skillFile}: ${error.message}`);
        }
      }

      logger.info(`✅ Discovered ${skills.length} skill(s) in ${workspacePath}`);
      return skills;
    } catch (error: any) {
      logger.warn(`Failed to discover skills: ${error.message}`);
      return [];
    }
  }

  /**
   * Parse SKILL.md file
   */
  async parseSkillFile(filePath: string): Promise<SkillDefinition | null> {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      return this.parseSkillContent(content, filePath);
    } catch (error: any) {
      throw Object.assign(new Error(`Failed to read skill file: ${error.message}`), { cause: error });
    }
  }

  /**
   * Parse YAML frontmatter (simple key: value, single-line) for name and description.
   * No external dependency; handles quoted and unquoted values.
   */
  private parseFrontmatter(content: string): { name?: string; description?: string } {
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return {};
    const block = match[1];
    const result: { name?: string; description?: string } = {};
    for (const line of block.split('\n')) {
      const nameMatch = line.match(/^name\s*:\s*(.+)$/i);
      if (nameMatch) {
        result.name = this.unquoteYamlValue(nameMatch[1].trim());
        continue;
      }
      const descMatch = line.match(/^description\s*:\s*(.+)$/i);
      if (descMatch) {
        result.description = this.unquoteYamlValue(descMatch[1].trim());
      }
    }
    return result;
  }

  private unquoteYamlValue(value: string): string {
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
    }
    return value;
  }

  /**
   * Parse skill content from markdown
   */
  parseSkillContent(content: string, filePath?: string): SkillDefinition | null {
    const lines = content.split('\n');
    const skill: Partial<SkillDefinition> = {
      name: '',
      description: '',
      instructions: [],
      commands: [],
      scripts: [],
      triggers: [],
      preconditions: [],
      steps: [],
      validation: [],
      metrics: {},
      taskTypes: [],
      filePatterns: [],
      frameworks: [],
      version: 1,
    };

    // Pre-fill from YAML frontmatter (e.g. vercel-labs/agent-skills style)
    const front = this.parseFrontmatter(content);
    if (front.name?.trim()) skill.name = front.name.trim();
    if (front.description?.trim()) skill.description = front.description.trim();

    let currentSection: string | null = null;
    let inCodeBlock = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // Skip code blocks
      if (line.startsWith('```')) {
        inCodeBlock = !inCodeBlock;
        continue;
      }
      if (inCodeBlock) continue;

      // Parse title (first # heading) only if name not already set from frontmatter
      if (line.startsWith('# ') && !skill.name) {
        skill.name = line.substring(2).trim();
        continue;
      }

      // Parse sections
      if (line.startsWith('## ')) {
        const section = line.substring(3).toLowerCase();
        if (section.includes('description')) {
          currentSection = 'description';
        } else if (section.includes('command') || section.includes('usage')) {
          currentSection = 'commands';
        } else if (section.includes('script')) {
          currentSection = 'scripts';
        } else if (section.includes('instruction') || section.includes('guide')) {
          currentSection = 'instructions';
        } else if (section.includes('trigger')) {
          currentSection = 'triggers';
        } else if (section.includes('precondition')) {
          currentSection = 'preconditions';
        } else if (section.includes('steps')) {
          currentSection = 'steps';
        } else if (section.includes('validation') || section.includes('verify')) {
          currentSection = 'validation';
        } else if (section.includes('metrics')) {
          currentSection = 'metrics';
        } else if (section.includes('task type')) {
          currentSection = 'taskTypes';
        } else if (section.includes('file pattern')) {
          currentSection = 'filePatterns';
        } else if (section.includes('framework')) {
          currentSection = 'frameworks';
        } else {
          currentSection = null;
        }
        continue;
      }

      // Parse content based on current section
      if (currentSection === 'description' && line && !line.startsWith('#')) {
        if (!skill.description) {
          skill.description = line;
        } else {
          skill.description += ' ' + line;
        }
      } else if (currentSection === 'commands' && line && !line.startsWith('#')) {
        if (line.startsWith('-') || line.startsWith('*')) {
          const command = line.substring(1).trim();
          if (command) {
            (skill.commands ||= []).push(command);
          }
        } else if (line && !line.startsWith('#')) {
          (skill.commands ||= []).push(line);
        }
      } else if (currentSection === 'scripts' && line && !line.startsWith('#')) {
        if (line.startsWith('-') || line.startsWith('*')) {
          const script = line.substring(1).trim();
          if (script) {
            (skill.scripts ||= []).push(script);
          }
        } else if (line && !line.startsWith('#')) {
          (skill.scripts ||= []).push(line);
        }
      } else if (currentSection === 'instructions' && line && !line.startsWith('#')) {
        if (line.startsWith('-') || line.startsWith('*')) {
          const instruction = line.substring(1).trim();
          if (instruction) {
            (skill.instructions ||= []).push(instruction);
          }
        } else if (line && !line.startsWith('#')) {
          (skill.instructions ||= []).push(line);
        }
      } else if (currentSection === 'triggers' && line && !line.startsWith('#')) {
        if (line.startsWith('-') || line.startsWith('*')) {
          const trigger = line.substring(1).trim();
          if (trigger) {
            (skill.triggers ||= []).push(trigger);
          }
        } else if (line && !line.startsWith('#')) {
          (skill.triggers ||= []).push(line);
        }
      } else if (
        ['preconditions', 'steps', 'validation', 'taskTypes', 'filePatterns', 'frameworks'].includes(currentSection || '') &&
        line &&
        !line.startsWith('#')
      ) {
        const value = (line.startsWith('-') || line.startsWith('*')) ? line.substring(1).trim() : line.trim();
        if (value) {
          const key = currentSection as 'preconditions' | 'steps' | 'validation' | 'taskTypes' | 'filePatterns' | 'frameworks';
          (skill[key] ||= []).push(value);
        }
      } else if (currentSection === 'metrics' && line && !line.startsWith('#')) {
        const normalizedLine = line.replace(/^[-*]\s*/, '');
        const pair = normalizedLine.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
        if (pair) {
          const key = pair[1];
          const raw = pair[2];
          const numeric = Number(raw);
          (skill.metrics ||= {})[key] = Number.isFinite(numeric) ? numeric : raw;
        }
      }
    }

    // Validate skill
    if (!skill.name) {
      // Try to infer name from file path
      if (filePath) {
        const dirName = path.dirname(filePath).split(path.sep).pop();
        skill.name = dirName || 'unknown';
      } else {
        return null;
      }
    }

    if (!skill.description && (!skill.instructions || skill.instructions.length === 0)) {
      return null;
    }

    return skill as SkillDefinition;
  }

  /**
   * Match skills to task
   */
  matchSkillsToTask(
    skills: SkillDefinition[],
    taskTitle: string,
    taskDescription?: string,
    options?: {
      taskType?: string;
      files?: string[];
      framework?: string;
    }
  ): SkillMatch[] {
    const matches: SkillMatch[] = [];
    const searchText = `${taskTitle} ${taskDescription || ''}`.toLowerCase();
    const fileList = options?.files || [];
    const taskType = options?.taskType?.toLowerCase();
    const framework = options?.framework?.toLowerCase();

    for (const skill of skills) {
      let score = 0;
      const reasons: string[] = [];

      // Check name match
      if (searchText.includes(skill.name.toLowerCase())) {
        score += 10;
        reasons.push(`Name match: ${skill.name}`);
      }

      // Check description match
      if (skill.description) {
        const descLower = skill.description.toLowerCase();
        const descWords = descLower.split(/\s+/);
        for (const word of descWords) {
          if (word.length > 3 && searchText.includes(word)) {
            score += 2;
            reasons.push(`Description keyword: ${word}`);
          }
        }
      }

      // Check trigger matches
      if (skill.triggers) {
        for (const trigger of skill.triggers) {
          if (searchText.includes(trigger.toLowerCase())) {
            score += 5;
            reasons.push(`Trigger match: ${trigger}`);
          }
        }
      }

      if (taskType && skill.taskTypes?.some((t) => t.toLowerCase() === taskType)) {
        score += 8;
        reasons.push(`Task type target: ${taskType}`);
      }

      if (framework && skill.frameworks?.some((f) => f.toLowerCase() === framework)) {
        score += 8;
        reasons.push(`Framework target: ${framework}`);
      }

      if (skill.filePatterns && fileList.length > 0) {
        for (const pattern of skill.filePatterns) {
          const normalizedPattern = pattern.replace(/\*\*/g, '').replace(/\*/g, '');
          if (fileList.some((file) => file.includes(normalizedPattern))) {
            score += 6;
            reasons.push(`File pattern target: ${pattern}`);
            break;
          }
        }
      }

      // Check instruction keywords
      if (skill.instructions && skill.instructions.length > 0) {
        for (const instruction of skill.instructions) {
          const words = instruction.toLowerCase().split(/\s+/);
          for (const word of words) {
            if (word.length > 4 && searchText.includes(word)) {
              score += 1;
              reasons.push(`Instruction keyword: ${word}`);
            }
          }
        }
      }

      if (score > 0) {
        matches.push({
          skill,
          score,
          reasons,
        });
      }
    }

    // Sort by score descending
    matches.sort((a, b) => b.score - a.score);

    return matches;
  }

  /**
   * Apply skill to agent context
   */
  applySkill(skill: SkillDefinition): string {
    const sections: string[] = [];

    sections.push(`## Skill: ${skill.name}`);
    if (skill.description) {
      sections.push(skill.description);
    }

    if (skill.instructions && skill.instructions.length > 0) {
      sections.push('\n### Instructions:');
      for (const instruction of skill.instructions) {
        sections.push(`- ${instruction}`);
      }
    }

    if (skill.preconditions && skill.preconditions.length > 0) {
      sections.push('\n### Preconditions:');
      for (const precondition of skill.preconditions) {
        sections.push(`- ${precondition}`);
      }
    }

    if (skill.steps && skill.steps.length > 0) {
      sections.push('\n### Steps:');
      for (const step of skill.steps) {
        sections.push(`- ${step}`);
      }
    }

    if (skill.validation && skill.validation.length > 0) {
      sections.push('\n### Validation:');
      for (const check of skill.validation) {
        sections.push(`- ${check}`);
      }
    }

    if (skill.commands && skill.commands.length > 0) {
      sections.push('\n### Commands:');
      for (const command of skill.commands) {
        sections.push(`- ${command}`);
      }
    }

    if (skill.scripts && skill.scripts.length > 0) {
      sections.push('\n### Scripts:');
      for (const script of skill.scripts) {
        sections.push(`- ${script}`);
      }
    }

    if (skill.metrics && Object.keys(skill.metrics).length > 0) {
      sections.push('\n### Metrics:');
      for (const [key, value] of Object.entries(skill.metrics)) {
        sections.push(`- ${key}: ${value}`);
      }
    }

    return sections.join('\n');
  }

  /**
   * Add a skill from raw markdown content (e.g. from remote fetch).
   * Writes to .opencode/skills/<skillName>/SKILL.md so discoverSkills finds it.
   */
  async addSkillFromContent(
    workspacePath: string,
    content: string,
    skillName: string
  ): Promise<string> {
    const skillDir = path.join(workspacePath, this.skillsDir);
    const skillSubDir = path.join(skillDir, skillName);
    await fs.mkdir(skillSubDir, { recursive: true });
    const skillFile = path.join(skillSubDir, 'SKILL.md');
    await fs.writeFile(skillFile, content, 'utf-8');
    logger.info(`✅ Added skill from content: ${skillFile}`);
    return skillFile;
  }

  /**
   * Create new SKILL.md file
   */
  async createSkill(
    workspacePath: string,
    skillName: string,
    skillDefinition: Partial<SkillDefinition>
  ): Promise<string> {
    const skillDir = path.join(workspacePath, this.skillsDir);
    const skillSubDir = path.join(skillDir, skillName);
    await fs.mkdir(skillSubDir, { recursive: true });

    const skillFile = path.join(skillSubDir, 'SKILL.md');
    const content = this.formatSkillMarkdown({
      name: skillName,
      description: skillDefinition.description || '',
      instructions: skillDefinition.instructions || [],
      commands: skillDefinition.commands || [],
      scripts: skillDefinition.scripts || [],
      triggers: skillDefinition.triggers || [],
      preconditions: skillDefinition.preconditions || [],
      steps: skillDefinition.steps || [],
      validation: skillDefinition.validation || [],
      metrics: skillDefinition.metrics || {},
      taskTypes: skillDefinition.taskTypes || [],
      filePatterns: skillDefinition.filePatterns || [],
      frameworks: skillDefinition.frameworks || [],
      version: skillDefinition.version || 1,
    });

    await fs.writeFile(skillFile, content, 'utf-8');
    logger.info(`✅ Created skill file: ${skillFile}`);

    return skillFile;
  }

  /**
   * Format skill as markdown
   */
  private formatSkillMarkdown(skill: SkillDefinition): string {
    const sections: string[] = [];

    sections.push(`# ${skill.name}`);
    sections.push('');

    if (skill.description) {
      sections.push('## Description');
      sections.push(skill.description);
      sections.push('');
    }

    if (skill.instructions && skill.instructions.length > 0) {
      sections.push('## Instructions');
      for (const instruction of skill.instructions) {
        sections.push(`- ${instruction}`);
      }
      sections.push('');
    }

    if (skill.commands && skill.commands.length > 0) {
      sections.push('## Commands');
      for (const command of skill.commands) {
        sections.push(`- ${command}`);
      }
      sections.push('');
    }

    if (skill.scripts && skill.scripts.length > 0) {
      sections.push('## Scripts');
      for (const script of skill.scripts) {
        sections.push(`- ${script}`);
      }
      sections.push('');
    }

    if (skill.triggers && skill.triggers.length > 0) {
      sections.push('## Triggers');
      for (const trigger of skill.triggers) {
        sections.push(`- ${trigger}`);
      }
      sections.push('');
    }

    if (skill.preconditions && skill.preconditions.length > 0) {
      sections.push('## Preconditions');
      for (const precondition of skill.preconditions) {
        sections.push(`- ${precondition}`);
      }
      sections.push('');
    }

    if (skill.steps && skill.steps.length > 0) {
      sections.push('## Steps');
      for (const step of skill.steps) {
        sections.push(`- ${step}`);
      }
      sections.push('');
    }

    if (skill.validation && skill.validation.length > 0) {
      sections.push('## Validation');
      for (const check of skill.validation) {
        sections.push(`- ${check}`);
      }
      sections.push('');
    }

    if (skill.taskTypes && skill.taskTypes.length > 0) {
      sections.push('## Task Types');
      for (const taskType of skill.taskTypes) {
        sections.push(`- ${taskType}`);
      }
      sections.push('');
    }

    if (skill.filePatterns && skill.filePatterns.length > 0) {
      sections.push('## File Patterns');
      for (const pattern of skill.filePatterns) {
        sections.push(`- ${pattern}`);
      }
      sections.push('');
    }

    if (skill.frameworks && skill.frameworks.length > 0) {
      sections.push('## Frameworks');
      for (const framework of skill.frameworks) {
        sections.push(`- ${framework}`);
      }
      sections.push('');
    }

    if (skill.metrics && Object.keys(skill.metrics).length > 0) {
      sections.push('## Metrics');
      for (const [key, value] of Object.entries(skill.metrics)) {
        sections.push(`- ${key}: ${value}`);
      }
      sections.push('');
    }

    if (typeof skill.version === 'number') {
      sections.push('## Version');
      sections.push(`- ${skill.version}`);
      sections.push('');
    }

    return sections.join('\n');
  }
}

export const skillService = new SkillService();
