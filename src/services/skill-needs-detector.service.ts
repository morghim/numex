/**
 * Phase 2: Detect exact skills needed for workspace from context.
 * No search — only mapping from WorkspaceSkillContext to NeededSkillSpec.
 */

import { logger } from '../utils/logger.js';
import { skillService } from './skill.service.js';
import type { WorkspaceSkillContext, NeededSkillSpec } from './skill-discovery/types.js';

const GAP_SCORE_THRESHOLD = 5;

/** Map framework/language to searchable skill topics. */
function stackToTopics(analysis: WorkspaceSkillContext['analysis']): string[] {
  const topics: string[] = [];
  const lang = analysis.primaryLanguage?.toLowerCase() ?? '';
  const fw = (analysis.framework ?? '').toLowerCase();

  if (lang === 'typescript' || lang === 'javascript') topics.push('TypeScript', 'JavaScript');
  if (lang === 'python') topics.push('Python');
  if (lang === 'go') topics.push('Go');
  if (lang === 'php') topics.push('PHP');
  if (lang === 'dart') topics.push('Dart', 'Flutter');
  if (lang === 'rust') topics.push('Rust');
  if (lang === 'java') topics.push('Java');

  if (fw === 'react') topics.push('React', 'JSX', 'React Native');
  if (fw === 'nextjs') topics.push('Next.js', 'React', 'Vercel');
  if (fw === 'vue') topics.push('Vue');
  if (fw === 'angular') topics.push('Angular');
  if (fw === 'nodejs') topics.push('Node.js', 'API');
  if (fw === 'laravel') topics.push('Laravel', 'PHP');
  if (fw === 'flutter') topics.push('Flutter', 'Dart');

  const deps = [...(analysis.dependencies?.backend ?? []), ...(analysis.dependencies?.frontend ?? [])];
  if (deps.some((d) => /^react(-dom)?$/i.test(d))) topics.push('React');
  if (deps.some((d) => /^(vitest|jest|@testing-library)/i.test(d))) topics.push('testing', 'unit tests');
  if (deps.some((d) => /eslint|prettier/i.test(d))) topics.push('lint', 'formatting');

  return [...new Set(topics)].filter(Boolean);
}

/** Map agent types to skill topics. */
function agentTypesToTopics(suggestedAgentTypes: string[]): Record<string, string[]> {
  const byAgent: Record<string, string[]> = {};
  const map: Record<string, string[]> = {
    backend: ['API', 'database', 'server', 'backend'],
    frontend: ['UI', 'accessibility', 'frontend', 'React', 'Vue'],
    qa: ['testing', 'e2e', 'unit tests', 'Vitest', 'Jest'],
    devops: ['CI', 'Docker', 'deploy', 'GitHub Actions'],
    orchestrator: [],
  };
  for (const agent of suggestedAgentTypes) {
    const key = agent.toLowerCase();
    if (map[key]) byAgent[agent] = map[key];
  }
  return byAgent;
}

/** Conventions to topics. */
function conventionsToTopics(conventions: string[]): string[] {
  const topics: string[] = [];
  const c = conventions.join(' ').toLowerCase();
  if (c.includes('contributing')) topics.push('commit message', 'contribution');
  if (c.includes('github')) topics.push('PR', 'GitHub');
  if (c.includes('test')) topics.push('testing');
  if (c.includes('lint')) topics.push('lint');
  return topics;
}

/**
 * Compute needed skill spec from workspace context (Phase 2).
 * Optionally run gap analysis so neededTopics only includes topics with no/weak existing coverage.
 */
export function detectNeededSkills(
  context: WorkspaceSkillContext,
  options: { gapAnalysis?: boolean } = {}
): NeededSkillSpec {
  const { gapAnalysis = true } = options;

  const requiredTopics = [
    ...stackToTopics(context.analysis),
    ...conventionsToTopics(context.conventions),
  ];
  const byAgent = agentTypesToTopics(context.suggestedAgentTypes);
  const allAgentTopics = Object.values(byAgent).flat();
  const requiredTopicsDedup = [...new Set([...requiredTopics, ...allAgentTopics])].filter(Boolean);

  let neededTopics = requiredTopicsDedup;

  if (gapAnalysis && context.existingSkillsFull.length > 0) {
    const gaps: string[] = [];
    for (const topic of requiredTopicsDedup) {
      const matches = skillService.matchSkillsToTask(
        context.existingSkillsFull,
        topic,
        undefined,
        { framework: context.analysis.framework }
      );
      const bestScore = matches.length > 0 ? Math.max(...matches.map((m) => m.score)) : 0;
      if (bestScore < GAP_SCORE_THRESHOLD) {
        gaps.push(topic);
      }
    }
    neededTopics = gaps.length > 0 ? gaps : requiredTopicsDedup;
    logger.info(`Gap analysis: ${neededTopics.length} topics need skills (of ${requiredTopicsDedup.length} required)`);
  }

  return {
    requiredTopics: requiredTopicsDedup,
    neededTopics,
    byAgent,
    framework: context.analysis.framework,
  };
}
