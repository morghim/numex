/**
 * Learning Loop types and interfaces
 */

export interface TaskPattern {
  id: string;
  patternHash: string;
  patternKeywords: string[];
  patternFiles: string[];
  patternCommands: string[];
  occurrenceCount: number;
  lastTaskId: string;
  lastTaskTitle: string;
  projectId: string;
  createdAt: string;
  updatedAt: string;
}

export interface AutoSkill {
  id: string;
  name: string;
  sourcePatternId: string;
  skillContent: string;
  triggerDefinition?: Record<string, unknown> | null;
  preconditions?: string[] | null;
  executionSteps?: string[] | null;
  validationChecks?: string[] | null;
  metricsJson?: Record<string, unknown> | null;
  version?: number;
  rollbackToVersion?: number | null;
  scope?: 'project' | 'global';
  lastPromotedAt?: string | null;
  lastRolledBackAt?: string | null;
  roiDelta?: number;
  timesApplied: number;
  timesSucceeded: number;
  timesFailed: number;
  effectivenessScore: number;
  status: 'draft' | 'active' | 'disabled' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface AutoRule {
  id: string;
  ruleName: string;
  ruleContent: string;
  sourceType: 'pr_review' | 'build_failure' | 'error_pattern';
  sourcePattern: string;
  occurrenceCount: number;
  projectId: string;
  scope: 'project' | 'global';
  fileGlob: string | null;
  confidence?: number;
  priority?: number;
  ttlHours?: number | null;
  source?: string | null;
  lastHitAt?: string | null;
  impactDelta?: number;
  conflictDomain?: 'security' | 'correctness' | 'style';
  disabledReason?: string | null;
  status: 'draft' | 'active' | 'disabled' | 'archived' | 'expired';
  createdAt: string;
  updatedAt: string;
}

export interface PatternStats {
  totalPatterns: number;
  totalAutoSkills: number;
  activeAutoSkills: number;
  totalAutoRules: number;
  activeAutoRules: number;
  totalSkillApplications: number;
  averageEffectiveness: number;
}

export interface RecordTaskInput {
  id: string;
  title: string;
  description?: string;
  filesToModify?: string[];
  commands?: string[];
  projectId: string;
}

export interface ReviewFeedbackInput {
  projectId: string;
  issueType: string;
  description: string;
  file: string;
  severity: string;
}

/** Pattern shape used when generating an auto-skill from a task pattern. */
export interface AutoSkillPattern {
  id: string;
  patternKeywords: string[];
  patternFiles: string[];
  patternCommands: string[];
  lastTaskTitle: string;
  occurrenceCount: number;
  projectId: string;
}
