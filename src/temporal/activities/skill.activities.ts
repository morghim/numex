/**
 * Skill Activities
 * Activities for skill discovery and application
 */

import { logger } from '../../utils/logger.js';
import { skillService } from '../../services/skill.service.js';
import { learningLoopService } from '../../services/learning-loop.service.js';
import { Task } from '../../database/repositories/task.repository.js';

export interface DiscoverSkillsInput {
  workspacePath: string;
}

export interface MatchSkillsToTaskInput {
  workspacePath: string;
  task: Task;
}

export interface MatchSkillsToTaskOutput {
  matchedSkills: Array<{
    skill: unknown;
    score: number;
    reasons: string[];
  }>;
}

/**
 * Discover skills in workspace
 */
export async function discoverSkillsActivity(
  input: DiscoverSkillsInput
): Promise<unknown[]> {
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
    task.description || undefined,
    {
      taskType: task.state,
      files: [...(task.filesToModify || []), ...(task.filesToRead || [])],
      framework: detectFramework(task),
    }
  );

  // Filter to top matches (score >= 5)
  const topMatches = matches.filter((m) => m.score >= 5);

  logger.info(`✅ Matched ${topMatches.length} skill(s) to task ${task.id}`);

  return {
    matchedSkills: topMatches,
  };
}

/**
 * Apply skills to prompt (includes both file-based skills and auto-generated skills from DB)
 */
export async function applySkillsToPromptActivity(
  workspacePath: string,
  basePrompt: string,
  task: Task
): Promise<string> {
  // Discover file-based skills
  const skills = await skillService.discoverSkills(workspacePath);

  // Also fetch auto-generated skills from the learning loop DB
  try {
    const autoSkills = await learningLoopService.getActiveAutoSkills(workspacePath);
    for (const autoSkill of autoSkills) {
      const parsed = skillService.parseSkillContent(autoSkill.skillContent);
      if (parsed) {
        skills.push(parsed);
      }
    }
    if (autoSkills.length > 0) {
      logger.info(`📚 Merged ${autoSkills.length} auto-skill(s) from learning loop`);
    }
  } catch (autoSkillError: unknown) {
    logger.warn(`⚠️ Could not fetch auto-skills: ${(autoSkillError as Error).message}`);
  }

  const matches = skillService.matchSkillsToTask(
    skills,
    task.title,
    task.description || undefined,
    {
      taskType: task.state,
      files: [...(task.filesToModify || []), ...(task.filesToRead || [])],
      framework: detectFramework(task),
    }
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

function detectFramework(task: Task): string | undefined {
  const fileText = [...(task.filesToModify || []), ...(task.filesToRead || [])].join(' ').toLowerCase();
  const desc = `${task.title} ${task.description || ''}`.toLowerCase();
  const signal = `${fileText} ${desc}`;
  if (signal.includes('react') || signal.includes('.tsx')) return 'react';
  if (signal.includes('temporal')) return 'temporal';
  if (signal.includes('express') || signal.includes('api')) return 'api';
  return undefined;
}
