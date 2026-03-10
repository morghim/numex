/**
 * Phase 3: Search for skills by needed topics.
 * Returns candidate sources (no fetch yet). Supports catalog and optional registry URL.
 */

import { logger } from '../utils/logger.js';
import type { NeededSkillSpec, SkillCandidateSource } from './skill-discovery/types.js';

export interface SkillSearchCatalogEntry {
  source: string;
  name?: string;
  description?: string;
  topics?: string[];
}

/** Default catalog: known skill sources with topics. Can be extended via config. */
const DEFAULT_CATALOG: SkillSearchCatalogEntry[] = [
  { source: 'cursor-config/skills/agent-skills/skills/react-native-best-practices/SKILL.md', name: 'react-native-best-practices', description: 'React Native performance and best practices', topics: ['React Native', 'React', 'performance'] },
  { source: '.cursur/skills-cursor/create-skill/SKILL.md', name: 'create-skill', description: 'Create Cursor Agent Skills', topics: ['skill', 'Cursor', 'React'] },
  { source: '.cursur/skills-cursor/create-rule/SKILL.md', name: 'create-rule', description: 'Create Cursor rules', topics: ['rule', 'Cursor'] },
  { source: '.cursur/skills-cursor/update-cursor-settings/SKILL.md', name: 'update-cursor-settings', description: 'Modify Cursor/VSCode settings', topics: ['Cursor', 'settings'] },
  { source: '.cursur/skills/api-review/SKILL.md', name: 'api-review', description: 'API review', topics: ['API', 'review'] },
  { source: '.cursur/skills/commit-message/SKILL.md', name: 'commit-message', description: 'Commit messages', topics: ['commit message', 'Git'] },
  { source: '.cursur/skills/git-workflow/SKILL.md', name: 'git-workflow', description: 'Git workflow', topics: ['Git', 'PR'] },
];

/**
 * Normalize topic for matching (lowercase, trim).
 */
function normalizeTopic(t: string): string {
  return t.toLowerCase().trim();
}

/**
 * Score how well a catalog entry matches needed topics.
 */
function scoreEntry(entry: SkillSearchCatalogEntry, neededTopics: string[]): number {
  const entryTopics = (entry.topics ?? []).map(normalizeTopic);
  const needed = neededTopics.map(normalizeTopic);
  let score = 0;
  for (const n of needed) {
    if (entryTopics.some((e) => e.includes(n) || n.includes(e))) score += 1;
  }
  return score;
}

/**
 * Search for skill candidates by needed spec (Phase 3).
 * Uses in-memory catalog; optional catalogOverride for tests or config.
 */
export function searchSkillCandidates(
  spec: NeededSkillSpec,
  options: { catalog?: SkillSearchCatalogEntry[]; maxCandidates?: number } = {}
): SkillCandidateSource[] {
  const catalog = options.catalog ?? DEFAULT_CATALOG;
  const maxCandidates = options.maxCandidates ?? 20;

  const needed = [...spec.neededTopics];
  if (needed.length === 0) {
    needed.push(...spec.requiredTopics);
  }
  if (needed.length === 0) {
    logger.info('Skill search: no topics to search');
    return [];
  }

  const scored = catalog.map((entry) => ({
    entry,
    score: scoreEntry(entry, needed),
  }));

  const withScore = scored.filter((s) => s.score > 0);
  withScore.sort((a, b) => b.score - a.score);

  const candidates: SkillCandidateSource[] = withScore.slice(0, maxCandidates).map(({ entry }) => ({
    source: entry.source,
    name: entry.name,
    description: entry.description,
    topics: entry.topics,
  }));

  logger.info(`Skill search: ${candidates.length} candidates for ${needed.length} topics`);
  return candidates;
}
