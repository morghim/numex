/**
 * Learning Loop row mappers (DB row -> entity)
 */

import type { AutoSkill, AutoRule, TaskPattern } from './learning-loop.types.js';

export function mapAutoSkillRow(row: Record<string, unknown>): AutoSkill {
  return {
    id: row.id as string,
    name: row.name as string,
    sourcePatternId: row.source_pattern_id as string,
    skillContent: row.skill_content as string,
    triggerDefinition: row.trigger_definition ? JSON.parse(row.trigger_definition as string) : null,
    preconditions: row.preconditions ? JSON.parse(row.preconditions as string) : null,
    executionSteps: row.execution_steps ? JSON.parse(row.execution_steps as string) : null,
    validationChecks: row.validation_checks ? JSON.parse(row.validation_checks as string) : null,
    metricsJson: row.metrics_json ? JSON.parse(row.metrics_json as string) : null,
    version: (row.version as number) ?? 1,
    rollbackToVersion: (row.rollback_to_version as number | null) ?? null,
    scope: (row.scope as 'project' | 'global') ?? 'project',
    lastPromotedAt: (row.last_promoted_at as string | null) ?? null,
    lastRolledBackAt: (row.last_rolled_back_at as string | null) ?? null,
    roiDelta: (row.roi_delta as number) ?? 0,
    timesApplied: row.times_applied as number,
    timesSucceeded: row.times_succeeded as number,
    timesFailed: row.times_failed as number,
    effectivenessScore: row.effectiveness_score as number,
    status: row.status as AutoSkill['status'],
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export function mapAutoRuleRow(row: Record<string, unknown>): AutoRule {
  return {
    id: row.id as string,
    ruleName: row.rule_name as string,
    ruleContent: row.rule_content as string,
    sourceType: row.source_type as AutoRule['sourceType'],
    sourcePattern: row.source_pattern as string,
    occurrenceCount: row.occurrence_count as number,
    projectId: row.project_id as string,
    scope: row.scope as 'project' | 'global',
    fileGlob: row.file_glob as string | null,
    confidence: (row.confidence as number) ?? 0.5,
    priority: (row.priority as number) ?? 50,
    ttlHours: (row.ttl_hours as number | null) ?? null,
    source: (row.source as string | null) ?? null,
    lastHitAt: (row.last_hit_at as string | null) ?? null,
    impactDelta: (row.impact_delta as number) ?? 0,
    conflictDomain: (row.conflict_domain as 'security' | 'correctness' | 'style') ?? 'correctness',
    disabledReason: (row.disabled_reason as string | null) ?? null,
    status: row.status as AutoRule['status'],
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export function mapPatternRow(row: Record<string, unknown>): TaskPattern {
  return {
    id: row.id as string,
    patternHash: row.pattern_hash as string,
    patternKeywords: JSON.parse((row.pattern_keywords as string) || '[]'),
    patternFiles: JSON.parse((row.pattern_files as string) || '[]'),
    patternCommands: JSON.parse((row.pattern_commands as string) || '[]'),
    occurrenceCount: row.occurrence_count as number,
    lastTaskId: row.last_task_id as string,
    lastTaskTitle: row.last_task_title as string,
    projectId: row.project_id as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}
