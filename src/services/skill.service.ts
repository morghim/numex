/**
 * Skill Service
 * Manages skill discovery, parsing, and application
 */

import { promises as fs } from 'fs';
import { logger } from '../utils/logger.js';
import path from 'path';
import { glob } from 'glob';

export interface SkillDefinition {
  name: string;
  description: string;
  commands?: string[];
  scripts?: string[];
  instructions: string[];
  triggers?: string[];
}

export interface SkillMatch {
  skill: SkillDefinition;
  score: number;
  reasons: string[];
}

export class SkillService {
  private skillsDir: string;

  constructor(skillsDir?: string) {
    this.skillsDir = skillsDir || process.env.SKILLS_DIR || '.opencode/skills';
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
      throw new Error(`Failed to read skill file: ${error.message}`);
    }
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
    };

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

      // Parse title (first # heading)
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
    taskDescription?: string
  ): SkillMatch[] {
    const matches: SkillMatch[] = [];
    const searchText = `${taskTitle} ${taskDescription || ''}`.toLowerCase();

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

    return sections.join('\n');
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
    await fs.mkdir(skillDir, { recursive: true });

    const skillFile = path.join(skillDir, `${skillName}.md`);
    const content = this.formatSkillMarkdown({
      name: skillName,
      description: skillDefinition.description || '',
      instructions: skillDefinition.instructions || [],
      commands: skillDefinition.commands || [],
      scripts: skillDefinition.scripts || [],
      triggers: skillDefinition.triggers || [],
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

    return sections.join('\n');
  }
}

export const skillService = new SkillService();
