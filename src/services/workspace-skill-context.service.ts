/**
 * Phase 1: Workspace analysis for skill discovery.
 * Analyzes codebase and existing skills before any search.
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import { logger } from '../utils/logger.js';
import { analyzeCodebase } from './codebase-analysis.service.js';
import { getProjectProfile } from './project-profile.service.js';
import { skillService } from './skill.service.js';
import type { WorkspaceSkillContext, ExistingSkillSummary } from './skill-discovery/types.js';

/**
 * Detect conventions from CONTRIBUTING, .github, README, etc.
 */
async function detectConventions(workspacePath: string): Promise<string[]> {
  const conventions: string[] = [];

  try {
    const contribPath = join(workspacePath, 'CONTRIBUTING.md');
    if (await fs.stat(contribPath).then(() => true).catch(() => false)) {
      conventions.push('CONTRIBUTING.md present');
    }
    const githubDir = join(workspacePath, '.github');
    if (await fs.stat(githubDir).then((s) => s.isDirectory()).catch(() => false)) {
      conventions.push('GitHub workflows/config present');
    }
    const readmePath = join(workspacePath, 'README.md');
    if (await fs.stat(readmePath).then(() => true).catch(() => false)) {
      conventions.push('README present');
    }
    const packagePath = join(workspacePath, 'package.json');
    if (await fs.stat(packagePath).then(() => true).catch(() => false)) {
      try {
        const raw = await fs.readFile(packagePath, 'utf-8');
        const pkg = JSON.parse(raw) as { scripts?: Record<string, string> };
        const scripts = pkg.scripts ?? {};
        if (scripts.test) conventions.push('npm/yarn test script');
        if (scripts.lint) conventions.push('lint script');
        if (scripts.build) conventions.push('build script');
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }

  return conventions;
}

/**
 * Build workspace skill context (Phase 1).
 * No network, no search — only local analysis.
 */
export async function buildWorkspaceSkillContext(workspacePath: string): Promise<WorkspaceSkillContext> {
  const analysis = await analyzeCodebase(workspacePath);
  const profile = await getProjectProfile(workspacePath);
  const discoveredSkills = await skillService.discoverSkills(workspacePath);

  const existingSkillNames = discoveredSkills.map((s) => s.name);
  const existingSkills: ExistingSkillSummary[] = discoveredSkills.map((s) => ({
    name: s.name,
    description: s.description,
    triggers: s.triggers,
    frameworks: s.frameworks,
  }));

  const conventions = await detectConventions(workspacePath);
  const suggestedAgentTypes = analysis.suggestions.agents ?? [];

  logger.info(
    `Workspace context: ${analysis.primaryLanguage}/${analysis.framework ?? 'none'}, ${existingSkillNames.length} existing skills, ${suggestedAgentTypes.length} agent types`
  );

  return {
    workspacePath,
    analysis,
    profile,
    existingSkillNames,
    existingSkills,
    existingSkillsFull: discoveredSkills,
    conventions,
    suggestedAgentTypes,
  };
}
