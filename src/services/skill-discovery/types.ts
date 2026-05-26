/**
 * Shared types for workspace-first skill discovery (Phases 1–6).
 */

import type { CodebaseAnalysis } from '../codebase-analysis.service.js';
import type { ProjectProfile } from '../project-profile.service.js';
import type { SkillDefinition } from '../skill.service.js';

/** Output of Phase 1: workspace analysis (before any search). */
export interface WorkspaceSkillContext {
  workspacePath: string;
  analysis: CodebaseAnalysis;
  profile: ProjectProfile;
  existingSkillNames: string[];
  existingSkills: ExistingSkillSummary[];
  /** Full definitions for gap analysis in Phase 2. */
  existingSkillsFull: SkillDefinition[];
  conventions: string[];
  suggestedAgentTypes: string[];
}

export interface ExistingSkillSummary {
  name: string;
  description?: string;
  triggers?: string[];
  frameworks?: string[];
}

/** Output of Phase 2: exact skills needed for workspace. */
export interface NeededSkillSpec {
  requiredTopics: string[];
  neededTopics: string[];
  byAgent: Record<string, string[]>;
  framework?: string;
}

/** Candidate source (Phase 3 output). */
export interface SkillCandidateSource {
  source: string;
  name?: string;
  description?: string;
  topics?: string[];
}

/** Security report (Phase 4). */
export interface SecurityReport {
  level: 'low' | 'medium' | 'high';
  findings: string[];
}

/** Candidate with content and security (after Phase 4). */
export interface SkillCandidateWithContent {
  source: string;
  content: string;
  inferredName: string;
  parsed: SkillDefinition | null;
  securityReport: SecurityReport;
}

/** Cursor compatibility result. */
export interface CursorCompatibilityResult {
  compatible: boolean;
  errors: string[];
  warnings: string[];
}
