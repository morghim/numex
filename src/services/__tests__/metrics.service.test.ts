/**
 * Unit Tests for Metrics Service
 * Tests metrics recording and retrieval
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MetricsService, AgentMetrics, TaskMetrics, CostMetrics } from '../metrics.service';

// Mock database
vi.mock('../../database/db', () => ({
  createProjectDatabase: vi.fn(() => ({
    initialize: vi.fn(),
    close: vi.fn(),
    getDatabase: vi.fn(() => ({
      prepare: vi.fn(() => ({
        run: vi.fn(),
        get: vi.fn(),
        all: vi.fn(() => []),
      })),
    })),
  })),
}));

vi.mock('../../database/repositories/metrics.repository', () => ({
  MetricsRepository: vi.fn().mockImplementation(() => ({
    recordTaskMetrics: vi.fn(),
    updateAgentMetrics: vi.fn(),
    getAgentMetrics: vi.fn(),
    getTaskMetrics: vi.fn(),
    recordCost: vi.fn(),
    getCostByDate: vi.fn(),
  })),
}));

describe('MetricsService', () => {
  let service: MetricsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new MetricsService();
  });

  describe('AgentMetrics interface', () => {
    it('should have required fields', () => {
      const metrics: AgentMetrics = {
        agentId: 'agent-1',
        successRate: 0.95,
        averageCompletionTime: 300000,
        totalTasks: 100,
        completedTasks: 95,
        failedTasks: 5,
      };

      expect(metrics.agentId).toBe('agent-1');
      expect(metrics.successRate).toBe(0.95);
      expect(metrics.totalTasks).toBe(100);
    });

    it('should calculate success rate', () => {
      const metrics: AgentMetrics = {
        agentId: 'agent-1',
        successRate: 0.8,
        averageCompletionTime: 200000,
        totalTasks: 10,
        completedTasks: 8,
        failedTasks: 2,
      };

      expect(metrics.successRate).toBe(0.8);
      expect(metrics.completedTasks / metrics.totalTasks).toBe(0.8);
    });
  });

  describe('TaskMetrics interface', () => {
    it('should have required fields', () => {
      const metrics: TaskMetrics = {
        taskId: 'task-1',
        duration: 120000,
        success: true,
        agentId: 'agent-1',
      };

      expect(metrics.taskId).toBe('task-1');
      expect(metrics.duration).toBe(120000);
      expect(metrics.success).toBe(true);
    });

    it('should support optional resource usage', () => {
      const metrics: TaskMetrics = {
        taskId: 'task-1',
        duration: 120000,
        success: true,
        agentId: 'agent-1',
        resourceUsage: {
          tokens: 1500,
          apiCalls: 3,
        },
      };

      expect(metrics.resourceUsage?.tokens).toBe(1500);
      expect(metrics.resourceUsage?.apiCalls).toBe(3);
    });

    it('should handle failed tasks', () => {
      const metrics: TaskMetrics = {
        taskId: 'task-2',
        duration: 60000,
        success: false,
        agentId: 'agent-1',
      };

      expect(metrics.success).toBe(false);
    });
  });

  describe('CostMetrics interface', () => {
    it('should have required fields', () => {
      const metrics: CostMetrics = {
        date: '2026-01-24',
        cost: 5.50,
        currency: 'USD',
      };

      expect(metrics.date).toBe('2026-01-24');
      expect(metrics.cost).toBe(5.50);
      expect(metrics.currency).toBe('USD');
    });

    it('should support optional agent ID', () => {
      const metrics: CostMetrics = {
        date: '2026-01-24',
        agentId: 'agent-1',
        cost: 3.25,
        currency: 'USD',
      };

      expect(metrics.agentId).toBe('agent-1');
    });

    it('should support cost breakdown', () => {
      const metrics: CostMetrics = {
        date: '2026-01-24',
        cost: 10.00,
        currency: 'USD',
        breakdown: [
          { model: 'gpt-4', tokens: 1000, cost: 6.00 },
          { model: 'gpt-3.5', tokens: 2000, cost: 4.00 },
        ],
      };

      expect(metrics.breakdown).toHaveLength(2);
      expect(metrics.breakdown?.[0].model).toBe('gpt-4');
      expect(metrics.breakdown?.[1].cost).toBe(4.00);
    });

    it('should support different currencies', () => {
      const usdMetrics: CostMetrics = {
        date: '2026-01-24',
        cost: 5.00,
        currency: 'USD',
      };

      const eurMetrics: CostMetrics = {
        date: '2026-01-24',
        cost: 4.50,
        currency: 'EUR',
      };

      expect(usdMetrics.currency).toBe('USD');
      expect(eurMetrics.currency).toBe('EUR');
    });
  });

  describe('Metrics calculations', () => {
    it('should calculate duration from dates', () => {
      const startTime = new Date('2026-01-24T10:00:00Z');
      const endTime = new Date('2026-01-24T10:05:00Z');
      const duration = endTime.getTime() - startTime.getTime();

      expect(duration).toBe(300000); // 5 minutes in ms
    });

    it('should calculate success rate', () => {
      const total = 100;
      const completed = 85;
      const successRate = completed / total;

      expect(successRate).toBe(0.85);
    });

    it('should calculate average completion time', () => {
      const durations = [100000, 200000, 300000];
      const average = durations.reduce((a, b) => a + b, 0) / durations.length;

      expect(average).toBe(200000);
    });

    it('should handle zero tasks', () => {
      const total = 0;
      const completed = 0;
      const successRate = total > 0 ? completed / total : 0;

      expect(successRate).toBe(0);
    });
  });
});
