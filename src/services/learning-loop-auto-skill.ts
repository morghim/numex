/**
 * Learning Loop: auto-skill generation helpers (pure functions)
 */

import type { SkillDefinition } from './skill.service.js';
import type { AutoSkillPattern } from './learning-loop.types.js';

/**
 * Build skill definition from a detected task pattern.
 */
export function buildAutoSkillDefinition(pattern: AutoSkillPattern): SkillDefinition {
  const skillName = pattern.patternKeywords.slice(0, 3).join('-');
  return {
    name: skillName,
    description:
      `Auto-generated skill from ${pattern.occurrenceCount} similar tasks. ` +
      `Last task: "${pattern.lastTaskTitle}"`,
    instructions: [
      `This skill applies to tasks involving: ${pattern.patternKeywords.join(', ')}`,
      ...(pattern.patternFiles.length > 0
        ? [`Typically modifies files matching: ${pattern.patternFiles.join(', ')}`]
        : []),
    ],
    commands: pattern.patternCommands,
    triggers: pattern.patternKeywords.slice(0, 5),
    preconditions: [
      `Task title/description contains one of: ${pattern.patternKeywords.slice(0, 5).join(', ')}`,
    ],
    steps: [
      'Inspect related files and tests before editing.',
      'Apply the smallest safe patch for the detected pattern.',
      'Run focused verification for modified files.',
    ],
    validation: [
      'Relevant tests pass.',
      'No lint/type regressions in touched files.',
    ],
    metrics: {
      passRate: 0,
      cycleTimeMs: 0,
      regressionRate: 0,
    },
  };
}

/**
 * Format a skill definition as SKILL.md markdown content.
 */
export function formatAutoSkillMarkdown(
  skill: SkillDefinition,
  pattern: { occurrenceCount: number }
): string {
  return [
    `# ${skill.name}`,
    '',
    '## Description',
    skill.description,
    '',
    `> Auto-generated from ${pattern.occurrenceCount} repeated task patterns.`,
    '',
    '## Instructions',
    ...skill.instructions.map((i) => `- ${i}`),
    '',
    ...(skill.commands && skill.commands.length > 0
      ? ['## Commands', ...skill.commands.map((c) => `- ${c}`), '']
      : []),
    '## Triggers',
    ...(skill.triggers || []).map((t) => `- ${t}`),
    '',
  ].join('\n');
}
