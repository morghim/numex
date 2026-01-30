/**
 * Skill Activities
 * Activities for skill discovery and application
 */

import { skillService } from '../../services/skill.service.js';
import { Task } from '../../database/repositories/task.repository.js';
import { logger } from '../../utils/logger.js';

export interface DiscoverSkillsInput {
  workspacePath: string;
}

export interface MatchSkillsToTaskInput {
  workspacePath: string;
  task: Task;
}

export interface MatchSkillsToTaskOutput {
  matchedSkills: Array<{
    skill: any;
    score: number;
    reasons: string[];
  }>;
}

/**
 * Discover skills in workspace
 */
export async function discoverSkillsActivity(
  input: DiscoverSkillsInput
): Promise<any[]> {
  const { workspacePath } = input;
  const skills = await skillService.discoverSkills(workspacePath);
  logger.info(`✅ Discovered ${skills.length} skill(s) in ${workspacePath}`);
  return skills;
}

/**
 * Match skills to task
 */
export async function matchSkillsToTaskActivity(
  input: MatchSkillsToTaskInput
): Promise<MatchSkillsToTaskOutput> {
  const { workspacePath, task } = input;

  // Discover skills
  const skills = await skillService.discoverSkills(workspacePath);

  // Match skills to task
  const matches = skillService.matchSkillsToTask(
    skills,
    task.title,
    task.description || undefined
  );

  // Filter to top matches (score >= 5)
  const topMatches = matches.filter((m) => m.score >= 5);

  logger.info(`✅ Matched ${topMatches.length} skill(s) to task ${task.id}`);

  return {
    matchedSkills: topMatches,
  };
}

/**
 * Apply skills to prompt
 */
export async function applySkillsToPromptActivity(
  workspacePath: string,
  basePrompt: string,
  task: Task
): Promise<string> {
  // Discover and match skills
  const skills = await skillService.discoverSkills(workspacePath);
  const matches = skillService.matchSkillsToTask(
    skills,
    task.title,
    task.description || undefined
  );

  // Apply top skills (score >= 5)
  const topSkills = matches
    .filter((m) => m.score >= 5)
    .map((m) => m.skill)
    .slice(0, 5); // Limit to top 5 skills

  if (topSkills.length === 0) {
    return basePrompt;
  }

  const skillSections: string[] = [basePrompt];
  skillSections.push('\n\n## Available Skills');
  skillSections.push('The following skills are available for this task:');
  skillSections.push('');

  for (const skill of topSkills) {
    skillSections.push(skillService.applySkill(skill));
    skillSections.push('');
  }

  skillSections.push(
    'You can use these skills to guide your work. Follow the instructions and use the commands/scripts as needed.'
  );

  logger.info(`✅ Applied ${topSkills.length} skill(s) to prompt for task ${task.id}`);

  return skillSections.join('\n');
}
