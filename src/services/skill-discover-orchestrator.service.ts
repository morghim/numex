/**
 * Orchestrator for workspace-first skill discovery (Phases 1–6).
 * Runs: analyze workspace → detect needs → search → fetch + security → (CLI shows + approval) → add to .cursur/skills.
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import { logger } from '../utils/logger.js';
import { buildWorkspaceSkillContext } from './workspace-skill-context.service.js';
import { detectNeededSkills } from './skill-needs-detector.service.js';
import { searchSkillCandidates } from './skill-search.service.js';
import { fetchRemoteContent } from './remote-fetch.service.js';
import { skillService } from './skill.service.js';
import { cursurService } from './cursur.service.js';
import { analyzeSkillSecurity } from './skill-security.service.js';
import { checkCursorCompatibility } from './skill-cursor-compat.service.js';
import type {
  WorkspaceSkillContext,
  NeededSkillSpec,
  SkillCandidateWithContent,
  SkillCandidateSource,
} from './skill-discovery/types.js';

export interface DiscoverResult {
  context: WorkspaceSkillContext;
  spec: NeededSkillSpec;
  candidatesWithContent: SkillCandidateWithContent[];
}

/**
 * Check if source is a remote URL or owner/repo (needs fetch).
 */
function isRemoteSource(source: string): boolean {
  const t = source.trim();
  if (/^https?:\/\//i.test(t)) return true;
  if (/^[^/]+\/[^/]+(\/[^/]*)?$/.test(t) && !t.startsWith('.')) return true;
  return false;
}

/**
 * Read skill content from local path (relative to workspace).
 */
async function readLocalSkill(workspacePath: string, source: string): Promise<{ content: string; inferredName: string }> {
  const fullPath = join(workspacePath, source);
  const content = await fs.readFile(fullPath, 'utf-8');
  const inferredName = skillService.parseSkillContent(content)?.name ?? source.split('/').pop()?.replace(/\.md$/i, '') ?? 'unknown';
  return { content, inferredName };
}

/**
 * Run Phases 1–4: analyze, detect needs, search, fetch + security.
 * Returns context, spec, and candidates with content for CLI to show and get approval.
 */
export async function runDiscoverPhases(
  workspacePath: string,
  options: { gapAnalysis?: boolean; catalog?: import('./skill-search.service.js').SkillSearchCatalogEntry[]; maxCandidates?: number } = {}
): Promise<DiscoverResult> {
  const context = await buildWorkspaceSkillContext(workspacePath);
  const spec = detectNeededSkills(context, { gapAnalysis: options.gapAnalysis ?? true });
  const candidateSources = searchSkillCandidates(spec, {
    catalog: options.catalog,
    maxCandidates: options.maxCandidates ?? 10,
  });

  const candidatesWithContent: SkillCandidateWithContent[] = [];

  for (const c of candidateSources) {
    try {
      let content: string;
      let inferredName: string;
      let sourceUrl: string;

      if (isRemoteSource(c.source)) {
        const fetched = await fetchRemoteContent(c.source);
        content = fetched.content;
        inferredName = fetched.inferredName;
        sourceUrl = fetched.sourceUrl;
      } else {
        const local = await readLocalSkill(workspacePath, c.source);
        content = local.content;
        inferredName = c.name ?? local.inferredName;
        sourceUrl = c.source;
      }

      const parsed = skillService.parseSkillContent(content);
      const securityReport = analyzeSkillSecurity(content);

      candidatesWithContent.push({
        source: sourceUrl,
        content,
        inferredName,
        parsed,
        securityReport,
      });
    } catch (err) {
      logger.warn(`Skipped candidate ${c.source}: ${(err as Error).message}`);
    }
  }

  return { context, spec, candidatesWithContent };
}

/**
 * Phase 6: Add approved candidates to .cursur/skills with Cursor compatibility check.
 * Writes only compatible skills (or all if allowIncompatible).
 */
export async function addApprovedCandidates(
  workspacePath: string,
  approved: SkillCandidateWithContent[],
  options: { allowIncompatible?: boolean } = {}
): Promise<{ added: string[]; skipped: { name: string; reason: string }[] }> {
  const added: string[] = [];
  const skipped: { name: string; reason: string }[] = [];

  for (const c of approved) {
    const name = c.parsed?.name ?? c.inferredName;
    const compat = checkCursorCompatibility(c.content, c.parsed);

    if (!compat.compatible && !options.allowIncompatible) {
      skipped.push({ name, reason: compat.errors.join('; ') });
      continue;
    }

    try {
      const skillPath = await cursurService.addSkillFromContent(workspacePath, c.content, name);
      added.push(skillPath);
    } catch (err) {
      skipped.push({ name, reason: (err as Error).message });
    }
  }

  return { added, skipped };
}
