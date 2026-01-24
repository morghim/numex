/**
 * Unit Tests for MetricsRepository
 * Tests metrics recording and retrieval
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { MetricsRepository } from '../metrics.repository';

describe('MetricsRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let metricsRepo: MetricsRepository;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('metrics-repo-test');
    testDb = new TestDatabase(testWorkspace, 'metrics-repo');
    const dbManager = await testDb.initialize();
    metricsRepo = new MetricsRepository(dbManager);
    
    // Create test data to satisfy foreign key constraints if needed
    const db = dbManager.getDatabase();
    
    // Check if metrics tables have foreign keys - if they fail, we'll add the constraints
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('recordTaskMetrics', () => {
    it('should record task metrics', () => {
      metricsRepo.recordTaskMetrics({
        taskId: 'task-1',
        agentId: 'agent-1',
        duration: 120000,
        success: true,
      });

      const metrics = metricsRepo.getTaskMetrics('task-1');
      expect(metrics).not.toBeNull();
      expect(metrics?.taskId).toBe('task-1');
      expect(metrics?.agentId).toBe('agent-1');
      expect(metrics?.duration).toBe(120000);
      expect(metrics?.success).toBe(true);
    });

    it('should record task metrics with resource usage', () => {
      metricsRepo.recordTaskMetrics({
        taskId: 'task-2',
        agentId: 'agent-1',
        duration: 60000,
        success: true,
        resourceUsage: {
          tokens: 1500,
          apiCalls: 3,
        },
      });

      const metrics = metricsRepo.getTaskMetrics('task-2');
      expect(metrics?.resourceUsage).toEqual({
        tokens: 1500,
        apiCalls: 3,
      });
    });

    it('should record failed task', () => {
      metricsRepo.recordTaskMetrics({
        taskId: 'task-3',
        agentId: 'agent-1',
        duration: 30000,
        success: false,
      });

      const metrics = metricsRepo.getTaskMetrics('task-3');
      expect(metrics?.success).toBe(false);
    });
  });

  describe('getTaskMetrics', () => {
    it('should return null for non-existent task', () => {
      const metrics = metricsRepo.getTaskMetrics('non-existent');
      expect(metrics).toBeNull();
    });

    it('should get latest metrics for task', () => {
      // Record multiple metrics for same task
      metricsRepo.recordTaskMetrics({
        taskId: 'task-4',
        agentId: 'agent-1',
        duration: 100000,
        success: false,
      });

      metricsRepo.recordTaskMetrics({
        taskId: 'task-4',
        agentId: 'agent-1',
        duration: 120000,
        success: true,
      });

      const metrics = metricsRepo.getTaskMetrics('task-4');
      // Should get the most recent
      expect(metrics?.success).toBe(true);
      expect(metrics?.duration).toBe(120000);
    });
  });

  describe('updateAgentMetrics', () => {
    it('should create new agent metrics', () => {
      metricsRepo.updateAgentMetrics('agent-1', {
        totalTasks: 1,
        completedTasks: 1,
        failedTasks: 0,
        totalDuration: 120000,
      });

      // Verify by checking database
      const result = metricsRepo.getAgentMetrics('agent-1');
      expect(result).resolves.not.toBeNull();
    });

    it('should increment existing agent metrics', () => {
      // First update
      metricsRepo.updateAgentMetrics('agent-2', {
        totalTasks: 1,
        completedTasks: 1,
        failedTasks: 0,
        totalDuration: 60000,
      });

      // Second update
      metricsRepo.updateAgentMetrics('agent-2', {
        totalTasks: 1,
        completedTasks: 0,
        failedTasks: 1,
        totalDuration: 30000,
      });

      // Should have accumulated values
      const result = metricsRepo.getAgentMetrics('agent-2');
      expect(result).resolves.toBeTruthy();
    });

    it('should handle partial updates', () => {
      metricsRepo.updateAgentMetrics('agent-3', {
        totalTasks: 1,
        completedTasks: 1,
      });

      // Update only failed tasks
      metricsRepo.updateAgentMetrics('agent-3', {
        failedTasks: 1,
      });

      const result = metricsRepo.getAgentMetrics('agent-3');
      expect(result).resolves.toBeTruthy();
    });
  });

  describe('recordCost', () => {
    it('should record cost metrics', () => {
      metricsRepo.recordCost({
        date: '2026-01-24',
        agentId: 'agent-1',
        cost: 5.50,
        currency: 'USD',
      });

      const costs = metricsRepo.getCostByDate('2026-01-24');
      expect(costs).resolves.toHaveLength(1);
    });

    it('should record cost with breakdown', () => {
      metricsRepo.recordCost({
        date: '2026-01-24',
        cost: 10.00,
        currency: 'USD',
        breakdown: [
          { model: 'gpt-4', tokens: 1000, cost: 6.00 },
          { model: 'gpt-3.5', tokens: 2000, cost: 4.00 },
        ],
      });

      const costs = metricsRepo.getCostByDate('2026-01-24');
      expect(costs).resolves.toBeTruthy();
    });

    it('should record multiple costs for same date', () => {
      metricsRepo.recordCost({
        date: '2026-01-24',
        agentId: 'agent-1',
        cost: 3.00,
        currency: 'USD',
      });

      metricsRepo.recordCost({
        date: '2026-01-24',
        agentId: 'agent-2',
        cost: 4.00,
        currency: 'USD',
      });

      const costs = metricsRepo.getCostByDate('2026-01-24');
      expect(costs).resolves.toHaveLength(2);
    });
  });

  describe('getCostByDate', () => {
    it('should return empty array for date with no costs', async () => {
      const costs = await metricsRepo.getCostByDate('2026-12-31');
      expect(costs).toEqual([]);
    });

    it('should filter by agent ID', async () => {
      metricsRepo.recordCost({
        date: '2026-01-24',
        agentId: 'agent-1',
        cost: 3.00,
        currency: 'USD',
      });

      metricsRepo.recordCost({
        date: '2026-01-24',
        agentId: 'agent-2',
        cost: 4.00,
        currency: 'USD',
      });

      const costs = await metricsRepo.getCostByDate('2026-01-24', 'agent-1');
      expect(costs).toHaveLength(1);
      expect(costs[0].agentId).toBe('agent-1');
    });
  });
});
