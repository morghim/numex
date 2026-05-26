/**
 * Skill Parser
 * Utility functions for parsing and validating skills
 */

import { SkillDefinition } from '../services/skill.service.js';

export interface ParsedSkill {
  skill: SkillDefinition;
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validate skill structure
 */
export function validateSkill(skill: SkillDefinition): ParsedSkill {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Required fields
  if (!skill.name || skill.name.trim().length === 0) {
    errors.push('Skill name is required');
  }

  if (!skill.description || skill.description.trim().length === 0) {
    errors.push('Skill description is required');
  }

  if (!skill.instructions || skill.instructions.length === 0) {
    warnings.push('Skill has no instructions');
  }

  // Validate commands
  if (skill.commands) {
    for (const command of skill.commands) {
      if (!command || command.trim().length === 0) {
        warnings.push('Empty command found');
      }
    }
  }

  // Validate scripts
  if (skill.scripts) {
    for (const script of skill.scripts) {
      if (!script || script.trim().length === 0) {
        warnings.push('Empty script found');
      }
    }
  }

  return {
    skill,
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Support skill inheritance and composition
 */
export function composeSkills(skills: SkillDefinition[]): SkillDefinition {
  if (skills.length === 0) {
    throw new Error('Cannot compose empty skills array');
  }

  if (skills.length === 1) {
    return skills[0];
  }

  // Merge skills
  const composed: SkillDefinition = {
    name: skills.map((s) => s.name).join(' + '),
    description: skills.map((s) => s.description).join('\n\n'),
    instructions: [],
    commands: [],
    scripts: [],
    triggers: [],
  };

  // Merge instructions
  for (const skill of skills) {
    if (skill.instructions) {
      composed.instructions.push(...skill.instructions);
    }
    if (skill.commands) {
      composed.commands!.push(...skill.commands);
    }
    if (skill.scripts) {
      composed.scripts!.push(...skill.scripts);
    }
    if (skill.triggers) {
      composed.triggers!.push(...skill.triggers);
    }
  }

  // Remove duplicates
  composed.instructions = [...new Set(composed.instructions)];
  composed.commands = [...new Set(composed.commands || [])];
  composed.scripts = [...new Set(composed.scripts || [])];
  composed.triggers = [...new Set(composed.triggers || [])];

  return composed;
}
