/**
 * Tests for learning-loop mappers (mapAutoSkillRow, mapAutoRuleRow, mapPatternRow)
 */

import { describe, it, expect } from 'vitest';
import {
  mapAutoSkillRow,
  mapAutoRuleRow,
  mapPatternRow,
} from '../learning-loop.mappers.js';

describe('learning-loop.mappers', () => {
  describe('mapAutoSkillRow', () => {
    it('maps full row to AutoSkill', () => {
      const row: Record<string, unknown> = {
        id: 's1',
        name: 'Skill',
        source_pattern_id: 'p1',
        skill_content: 'content',
        trigger_definition: '{"x":1}',
        preconditions: '[]',
        execution_steps: '[]',
        validation_checks: '[]',
        metrics_json: '{}',
        version: 2,
        rollback_to_version: 1,
        scope: 'global',
        last_promoted_at: '2024-01-01',
        last_rolled_back_at: null,
        roi_delta: 0.5,
        times_applied: 10,
        times_succeeded: 8,
        times_failed: 2,
        effectiveness_score: 0.8,
        status: 'active',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
      };
      const out = mapAutoSkillRow(row);
      expect(out.id).toBe('s1');
      expect(out.name).toBe('Skill');
      expect(out.triggerDefinition).toEqual({ x: 1 });
      expect(out.version).toBe(2);
      expect(out.rollbackToVersion).toBe(1);
      expect(out.scope).toBe('global');
      expect(out.status).toBe('active');
    });

    it('defaults optional fields when null or missing', () => {
      const row: Record<string, unknown> = {
        id: 's2',
        name: 'S2',
        source_pattern_id: 'p2',
        skill_content: '',
        trigger_definition: null,
        preconditions: null,
        execution_steps: null,
        validation_checks: null,
        metrics_json: null,
        version: null,
        rollback_to_version: null,
        scope: null,
        last_promoted_at: null,
        last_rolled_back_at: null,
        roi_delta: null,
        times_applied: 0,
        times_succeeded: 0,
        times_failed: 0,
        effectiveness_score: 0,
        status: 'draft',
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      };
      const out = mapAutoSkillRow(row);
      expect(out.triggerDefinition).toBeNull();
      expect(out.preconditions).toBeNull();
      expect(out.version).toBe(1);
      expect(out.rollbackToVersion).toBeNull();
      expect(out.scope).toBe('project');
    });
  });

  describe('mapAutoRuleRow', () => {
    it('maps full row to AutoRule', () => {
      const row: Record<string, unknown> = {
        id: 'r1',
        rule_name: 'Rule',
        rule_content: 'content',
        source_type: 'build',
        source_pattern: 'pattern',
        occurrence_count: 5,
        project_id: 'p1',
        scope: 'global',
        file_glob: '*.ts',
        confidence: 0.9,
        priority: 60,
        ttl_hours: 24,
        source: 'lint',
        last_hit_at: '2024-01-01',
        impact_delta: 0.1,
        conflict_domain: 'security',
        disabled_reason: null,
        status: 'active',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
      };
      const out = mapAutoRuleRow(row);
      expect(out.id).toBe('r1');
      expect(out.ruleName).toBe('Rule');
      expect(out.sourceType).toBe('build');
      expect(out.conflictDomain).toBe('security');
      expect(out.confidence).toBe(0.9);
      expect(out.priority).toBe(60);
      expect(out.ttlHours).toBe(24);
    });

    it('defaults optional fields', () => {
      const row: Record<string, unknown> = {
        id: 'r2',
        rule_name: 'R2',
        rule_content: '',
        source_type: 'pr',
        source_pattern: '',
        occurrence_count: 0,
        project_id: 'p2',
        scope: null,
        file_glob: null,
        confidence: null,
        priority: null,
        ttl_hours: null,
        source: null,
        last_hit_at: null,
        impact_delta: null,
        conflict_domain: null,
        disabled_reason: null,
        status: 'disabled',
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      };
      const out = mapAutoRuleRow(row);
      expect(out.confidence).toBe(0.5);
      expect(out.priority).toBe(50);
      expect(out.conflictDomain).toBe('correctness');
    });

    it('maps conflict_domain style', () => {
      const row: Record<string, unknown> = {
        id: 'r3',
        rule_name: 'Style',
        rule_content: 'content',
        source_type: 'lint',
        source_pattern: 'p',
        occurrence_count: 1,
        project_id: 'p1',
        scope: 'project',
        file_glob: null,
        confidence: 0.5,
        priority: 50,
        ttl_hours: null,
        source: null,
        last_hit_at: null,
        impact_delta: 0,
        conflict_domain: 'style',
        disabled_reason: null,
        status: 'active',
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      };
      const out = mapAutoRuleRow(row);
      expect(out.conflictDomain).toBe('style');
    });
  });

  describe('mapPatternRow', () => {
    it('maps full row to TaskPattern', () => {
      const row: Record<string, unknown> = {
        id: 'pat1',
        pattern_hash: 'hash',
        pattern_keywords: '["a","b"]',
        pattern_files: '["src/a.ts"]',
        pattern_commands: '["npm test"]',
        occurrence_count: 3,
        last_task_id: 't1',
        last_task_title: 'Title',
        project_id: 'p1',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
      };
      const out = mapPatternRow(row);
      expect(out.id).toBe('pat1');
      expect(out.patternHash).toBe('hash');
      expect(out.patternKeywords).toEqual(['a', 'b']);
      expect(out.patternFiles).toEqual(['src/a.ts']);
      expect(out.patternCommands).toEqual(['npm test']);
      expect(out.occurrenceCount).toBe(3);
    });

    it('defaults pattern_keywords/files/commands to empty arrays when missing', () => {
      const row: Record<string, unknown> = {
        id: 'pat2',
        pattern_hash: 'h',
        pattern_keywords: null,
        pattern_files: null,
        pattern_commands: null,
        occurrence_count: 0,
        last_task_id: '',
        last_task_title: '',
        project_id: 'p2',
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      };
      const out = mapPatternRow(row);
      expect(out.patternKeywords).toEqual([]);
      expect(out.patternFiles).toEqual([]);
      expect(out.patternCommands).toEqual([]);
    });

    it('parses pattern_keywords when empty string uses fallback []', () => {
      const row: Record<string, unknown> = {
        id: 'p3',
        pattern_hash: 'h',
        pattern_keywords: '',
        pattern_files: '',
        pattern_commands: '',
        occurrence_count: 0,
        last_task_id: '',
        last_task_title: '',
        project_id: 'p1',
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      };
      const out = mapPatternRow(row);
      expect(out.patternKeywords).toEqual([]);
      expect(out.patternFiles).toEqual([]);
      expect(out.patternCommands).toEqual([]);
    });
  });
});
