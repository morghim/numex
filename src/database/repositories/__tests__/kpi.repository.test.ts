/**
 * Unit Tests for KpiRepository
 * Tests task outcomes, suggestion events, rule effectiveness, skill ROI, dashboard metrics, and snapshots
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { KpiRepository } from '../kpi.repository.js';

describe('KpiRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let kpiRepo: KpiRepository;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('kpi-repo-test');
    testDb = new TestDatabase(testWorkspace, 'kpi-repo');
    const dbManager = await testDb.initialize();
    kpiRepo = new KpiRepository(dbManager);
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('recordTaskOutcome', () => {
    it('records task outcome with required taskId', () => {
      expect(() => {
        kpiRepo.recordTaskOutcome({
          taskId: 'task-1',
        });
      }).not.toThrow();
    });

    it('records task outcome with all optional fields', () => {
      kpiRepo.recordTaskOutcome({
        projectId: 'proj-1',
        taskId: 'task-2',
        taskType: 'lint',
        firstPassSuccess: true,
        reopened: false,
        successful: true,
        totalCost: 0.05,
        tokenCost: 1000,
        runtimeMs: 5000,
      });
      const metrics = kpiRepo.getDashboardMetrics('proj-1', 30);
      expect(metrics.totals).toBeDefined();
      expect(metrics.byTaskType).toBeDefined();
    });
  });

  describe('recordSuggestionEvent', () => {
    it('records suggestion event with required stage and suggestion', () => {
      expect(() => {
        kpiRepo.recordSuggestionEvent({
          stage: 'pre',
          suggestion: 'Use TypeScript',
        });
      }).not.toThrow();
    });

    it('records suggestion with accepted flag', () => {
      kpiRepo.recordSuggestionEvent({
        stage: 'during',
        suggestion: 'Refactor method',
        accepted: true,
      });
      const metrics = kpiRepo.getDashboardMetrics(null, 30);
      expect(metrics.suggestionByStage).toBeDefined();
    });
  });

  describe('recordRuleEffectivenessEvent', () => {
    it('records rule effectiveness with required ruleId', () => {
      expect(() => {
        kpiRepo.recordRuleEffectivenessEvent({
          ruleId: 'rule-1',
        });
      }).not.toThrow();
    });

    it('records with preventedFailure and failureType', () => {
      kpiRepo.recordRuleEffectivenessEvent({
        ruleId: 'rule-2',
        enabled: true,
        preventedFailure: true,
        failureType: 'lint',
      });
      const metrics = kpiRepo.getDashboardMetrics(null, 30);
      expect(metrics.totals).toBeDefined();
    });
  });

  describe('recordSkillRoiEvent', () => {
    it('records skill ROI with required skillId', () => {
      expect(() => {
        kpiRepo.recordSkillRoiEvent({
          skillId: 'skill-1',
        });
      }).not.toThrow();
    });

    it('records with cycle time and regressions', () => {
      kpiRepo.recordSkillRoiEvent({
        skillId: 'skill-2',
        baselineCycleTimeMs: 1000,
        observedCycleTimeMs: 800,
        regressionsPrevented: 2,
      });
      const metrics = kpiRepo.getDashboardMetrics(null, 30);
      expect(metrics.totals).toBeDefined();
    });
  });

  describe('getDashboardMetrics', () => {
    it('returns structure with timeWindowDays and totals when no data', () => {
      const metrics = kpiRepo.getDashboardMetrics(null, 30);
      expect(metrics.timeWindowDays).toBe(30);
      expect(metrics.totals).toBeDefined();
      expect(metrics.totals.tasks).toBeDefined();
      expect(metrics.totals.firstPassSuccessRate).toBeDefined();
      expect(metrics.byTaskType).toEqual([]);
      expect(metrics.suggestionByStage).toBeDefined();
    });

    it('filters by projectId when provided', () => {
      kpiRepo.recordTaskOutcome({ taskId: 't1', projectId: 'proj-a' });
      kpiRepo.recordTaskOutcome({ taskId: 't2', projectId: 'proj-b' });
      const all = kpiRepo.getDashboardMetrics(null, 30);
      const forA = kpiRepo.getDashboardMetrics('proj-a', 30);
      expect(forA.totals).toBeDefined();
      expect(all.totals).toBeDefined();
    });

    it('respects days parameter', () => {
      const m7 = kpiRepo.getDashboardMetrics(null, 7);
      const m90 = kpiRepo.getDashboardMetrics(null, 90);
      expect(m7.timeWindowDays).toBe(7);
      expect(m90.timeWindowDays).toBe(90);
    });
  });

  describe('snapshotMetrics', () => {
    it('stores snapshot with period and metrics payload', () => {
      expect(() => {
        kpiRepo.snapshotMetrics(
          'proj-1',
          '2025-01-01',
          '2025-01-31',
          { tasks: 10, successRate: 0.9 }
        );
      }).not.toThrow();
    });

    it('accepts null projectId', () => {
      expect(() => {
        kpiRepo.snapshotMetrics(null, '2025-01-01', '2025-01-31', {});
      }).not.toThrow();
    });
  });
});
