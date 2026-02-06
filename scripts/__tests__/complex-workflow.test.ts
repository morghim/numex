/**
 * Unit Tests for Complex Workflow Script
 * Tests multi-agent workflow orchestration
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { WorkflowResult } from '../dev/complex-workflow.js';

// Mock dependencies before imports
vi.mock('../../src/services/task.service.js', () => ({
  taskService: {
    getTask: vi.fn(),
  },
}));

vi.mock('../../src/services/agent.service.js', () => ({
  agentService: {
    getAgentByType: vi.fn(),
  },
}));

vi.mock('../../src/services/cursor-agent.service.js', () => ({
  cursorAgentService: {
    spawnAgentAndCollectResponse: vi.fn(),
  },
}));

vi.mock('../../src/services/agent-workspace.service.js', () => ({
  agentWorkspaceService: {
    createAgentWorkspace: vi.fn(),
  },
}));

vi.mock('../../src/cli/utils/output.js', () => ({
  formatSuccess: vi.fn((msg: string) => console.log(msg)),
  formatError: vi.fn((msg: string) => console.error(msg)),
  formatInfo: vi.fn((msg: string) => console.log(msg)),
  formatSection: vi.fn((msg: string) => console.log(msg)),
  formatWarning: vi.fn((msg: string) => console.warn(msg)),
}));

import { taskService } from '../../src/services/task.service.js';
import { agentService } from '../../src/services/agent.service.js';
import { cursorAgentService } from '../../src/services/cursor-agent.service.js';
import { agentWorkspaceService } from '../../src/services/agent-workspace.service.js';

describe('Complex Workflow', () => {
  const mockWorkspacePath = '/test/workspace';
  const mockTaskId = 'task-123';
  const mockTask = {
    id: mockTaskId,
    title: 'Test Task',
    description: 'Test task description',
    state: 'BACKLOG',
  };

  const mockPlannerAgent = {
    id: 'planner-1',
    type: 'planner',
    name: 'Planner Agent',
    enabled: true,
  };

  const mockImplementerAgent = {
    id: 'implementer-1',
    type: 'implementer',
    name: 'Implementer Agent',
    enabled: true,
  };

  const mockVerifierAgent = {
    id: 'verifier-1',
    type: 'verifier',
    name: 'Verifier Agent',
    enabled: true,
  };

  const mockQAAgent = {
    id: 'qa-1',
    type: 'qa',
    name: 'QA Agent',
    enabled: true,
  };

  const mockSecurityAgent = {
    id: 'security-1',
    type: 'security',
    name: 'Security Agent',
    enabled: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Default mocks
    vi.mocked(taskService.getTask).mockResolvedValue(mockTask as any);
    vi.mocked(agentWorkspaceService.createAgentWorkspace).mockResolvedValue('/test/workspace/agent-workspace');
    vi.mocked(cursorAgentService.spawnAgentAndCollectResponse).mockResolvedValue('Mock response');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('validateSecurityRequirements', () => {
    it('should validate security requirements', async () => {
      const { validateSecurityRequirements } = await import('../dev/complex-workflow.js');
      
      const result = validateSecurityRequirements(mockWorkspacePath);
      
      expect(result).toBeDefined();
      expect(result.valid).toBe(true); // Should be valid by default (no issues)
      expect(Array.isArray(result.issues)).toBe(true);
      expect(result.issues.length).toBe(0);
    });

    it('should return valid when no issues found', async () => {
      const { validateSecurityRequirements } = await import('../dev/complex-workflow.js');
      
      const result = validateSecurityRequirements('/test/path');
      
      expect(result.valid).toBe(true);
      expect(result.issues).toEqual([]);
    });
  });

  describe('runPlannerAgent', () => {
    it('should successfully run planner agent', async () => {
      vi.mocked(agentService.getAgentByType).mockResolvedValue(mockPlannerAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse).mockResolvedValue('Test plan with steps');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipVerifier: true,
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.planner).toBeDefined();
      expect(result.results.planner?.success).toBe(true);
      expect(agentService.getAgentByType).toHaveBeenCalledWith(mockWorkspacePath, 'planner');
      expect(cursorAgentService.spawnAgentAndCollectResponse).toHaveBeenCalled();
    });

    it('should handle planner agent not found', async () => {
      vi.mocked(agentService.getAgentByType).mockResolvedValue(null);

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      // Planner agent not found should return error result
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipVerifier: true,
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error).toContain('Planner agent not found');
    });

    it('should handle planner agent failure', async () => {
      vi.mocked(agentService.getAgentByType).mockResolvedValue(mockPlannerAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse).mockRejectedValue(
        new Error('Planner failed')
      );

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipVerifier: true,
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.planner?.success).toBe(false);
      expect(result.success).toBe(false);
    });
  });

  describe('runImplementerAgent', () => {
    it('should successfully run implementer agent', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipVerifier: true,
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.implementer).toBeDefined();
      expect(result.results.implementer?.success).toBe(true);
      expect(agentService.getAgentByType).toHaveBeenCalledWith(mockWorkspacePath, 'implementer');
    });

    it('should handle implementer agent not found', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(null);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse).mockResolvedValueOnce('Test plan');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      // Implementer is required, so it should return error result
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipVerifier: true,
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error).toContain('Implementer agent not found');
    });

    it('should handle implementer agent failure', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockRejectedValueOnce(new Error('Implementation failed'));

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipVerifier: true,
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.implementer?.success).toBe(false);
      expect(result.success).toBe(false);
      expect(result.stage).toBe('implementation');
    });
  });

  describe('runVerifierAgent', () => {
    it('should successfully run verifier agent', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification passed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.verifier).toBeDefined();
      expect(result.results.verifier?.success).toBe(true);
      expect(agentService.getAgentByType).toHaveBeenCalledWith(mockWorkspacePath, 'verifier');
    });

    it('should handle verification issues', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification found some issues');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.verifier).toBeDefined();
      expect(result.results.verifier?.issues.length).toBeGreaterThan(0);
      expect(result.success).toBe(true); // Workflow continues despite issues
    });

    it('should handle verifier agent not found gracefully', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(null);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      // Verifier agent not found should be handled gracefully (like QA and Security)
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.verifier).toBeDefined();
      expect(result.results.verifier?.success).toBe(true); // Should succeed even if verifier agent not found
      expect(result.success).toBe(true);
    });
  });

  describe('runQAAgent', () => {
    it('should successfully run QA agent', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any)
        .mockResolvedValueOnce(mockQAAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification passed')
        .mockResolvedValueOnce('All tests passed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipSecurity: true,
      });

      expect(result.results.qa).toBeDefined();
      expect(result.results.qa?.success).toBe(true);
      expect(agentService.getAgentByType).toHaveBeenCalledWith(mockWorkspacePath, 'qa');
    });

    it('should handle QA agent not found gracefully', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any)
        .mockResolvedValueOnce(null);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification passed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipSecurity: true,
      });

      expect(result.results.qa).toBeDefined();
      expect(result.results.qa?.success).toBe(true); // Should succeed even if QA agent not found
      expect(result.success).toBe(true);
    });

    it('should handle QA agent failure', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any)
        .mockResolvedValueOnce(mockQAAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification passed')
        .mockRejectedValueOnce(new Error('QA tests failed'));

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipSecurity: true,
      });

      expect(result.results.qa?.success).toBe(false);
      expect(result.success).toBe(true); // Workflow continues
    });
  });

  describe('runSecurityAgent', () => {
    it('should successfully run security agent', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any)
        .mockResolvedValueOnce(mockQAAgent as any)
        .mockResolvedValueOnce(mockSecurityAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification passed')
        .mockResolvedValueOnce('All tests passed')
        .mockResolvedValueOnce('Security review passed - no vulnerabilities found');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {});

      expect(result.results.security).toBeDefined();
      expect(result.results.security?.success).toBe(true);
      expect(result.results.security?.vulnerabilities.length).toBe(0);
      expect(agentService.getAgentByType).toHaveBeenCalledWith(mockWorkspacePath, 'security');
    });

    it('should detect security vulnerabilities', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any)
        .mockResolvedValueOnce(mockQAAgent as any)
        .mockResolvedValueOnce(mockSecurityAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification passed')
        .mockResolvedValueOnce('All tests passed')
        .mockResolvedValueOnce('Security review found vulnerability: SQL injection risk');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {});

      expect(result.results.security).toBeDefined();
      expect(result.results.security?.vulnerabilities.length).toBeGreaterThan(0);
      expect(result.success).toBe(true); // Workflow completes but with warnings
    });

    it('should handle security agent not found gracefully', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any)
        .mockResolvedValueOnce(mockQAAgent as any)
        .mockResolvedValueOnce(null);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification passed')
        .mockResolvedValueOnce('All tests passed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {});

      expect(result.results.security).toBeDefined();
      expect(result.results.security?.success).toBe(true); // Should succeed even if security agent not found
      expect(result.success).toBe(true);
    });
  });

  describe('runComplexWorkflow', () => {
    it('should run complete workflow with all stages', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any)
        .mockResolvedValueOnce(mockQAAgent as any)
        .mockResolvedValueOnce(mockSecurityAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Detailed implementation plan')
        .mockResolvedValueOnce('Code implementation completed')
        .mockResolvedValueOnce('Verification passed - all checks OK')
        .mockResolvedValueOnce('All tests passed successfully')
        .mockResolvedValueOnce('Security review passed - no issues found');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {});

      expect(result.success).toBe(true);
      expect(result.stage).toBe('completed');
      expect(result.results.planner).toBeDefined();
      expect(result.results.implementer).toBeDefined();
      expect(result.results.verifier).toBeDefined();
      expect(result.results.qa).toBeDefined();
      expect(result.results.security).toBeDefined();
    });

    it('should handle task not found', async () => {
      vi.mocked(taskService.getTask).mockResolvedValue(null);

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      // Task not found should return error result
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {});

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error).toContain('Task not found');
    });

    it('should skip planner when option is set', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockImplementerAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Implementation completed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipPlanner: true,
        skipVerifier: true,
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.planner).toBeUndefined();
      expect(result.results.implementer).toBeDefined();
      expect(result.success).toBe(true);
    });

    it('should skip verifier when option is set', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipVerifier: true,
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.verifier).toBeUndefined();
      expect(result.results.implementer).toBeDefined();
      expect(result.success).toBe(true);
    });

    it('should skip QA when option is set', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification passed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipQA: true,
        skipSecurity: true,
      });

      expect(result.results.qa).toBeUndefined();
      expect(result.results.verifier).toBeDefined();
      expect(result.success).toBe(true);
    });

    it('should skip security when option is set', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any)
        .mockResolvedValueOnce(mockVerifierAgent as any)
        .mockResolvedValueOnce(mockQAAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed')
        .mockResolvedValueOnce('Verification passed')
        .mockResolvedValueOnce('All tests passed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipSecurity: true,
      });

      expect(result.results.security).toBeUndefined();
      expect(result.results.qa).toBeDefined();
      expect(result.success).toBe(true);
    });

    it('should handle workflow errors gracefully', async () => {
      vi.mocked(taskService.getTask).mockRejectedValue(new Error('Database error'));

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      // Workflow should catch errors and return a failure result
      const result = await runComplexWorkflow(mockWorkspacePath, mockTaskId, {});

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error).toContain('Database error');
    });

    it('should create workspaces for each agent', async () => {
      vi.mocked(agentService.getAgentByType)
        .mockResolvedValueOnce(mockPlannerAgent as any)
        .mockResolvedValueOnce(mockImplementerAgent as any);
      vi.mocked(cursorAgentService.spawnAgentAndCollectResponse)
        .mockResolvedValueOnce('Test plan')
        .mockResolvedValueOnce('Implementation completed');

      const { runComplexWorkflow } = await import('../dev/complex-workflow.js');
      
      await runComplexWorkflow(mockWorkspacePath, mockTaskId, {
        skipVerifier: true,
        skipQA: true,
        skipSecurity: true,
      });

      expect(agentWorkspaceService.createAgentWorkspace).toHaveBeenCalledTimes(2);
      expect(agentWorkspaceService.createAgentWorkspace).toHaveBeenCalledWith(
        mockWorkspacePath,
        mockPlannerAgent.id,
        'planner',
        mockTaskId
      );
      expect(agentWorkspaceService.createAgentWorkspace).toHaveBeenCalledWith(
        mockWorkspacePath,
        mockImplementerAgent.id,
        'implementer',
        mockTaskId
      );
    });
  });

  describe('WorkflowResult interface', () => {
    it('should have correct structure', () => {
      const result: WorkflowResult = {
        success: true,
        stage: 'completed',
        results: {
          planner: {
            sessionId: 'session-1',
            plan: 'Test plan',
            success: true,
          },
          implementer: {
            sessionId: 'session-2',
            success: true,
            changes: ['file1.ts', 'file2.ts'],
          },
          verifier: {
            sessionId: 'session-3',
            success: true,
            issues: [],
          },
          qa: {
            sessionId: 'session-4',
            success: true,
            testResults: 'All tests passed',
          },
          security: {
            sessionId: 'session-5',
            success: true,
            vulnerabilities: [],
            recommendations: [],
          },
        },
      };

      expect(result.success).toBe(true);
      expect(result.stage).toBe('completed');
      expect(result.results.planner).toBeDefined();
      expect(result.results.implementer).toBeDefined();
      expect(result.results.verifier).toBeDefined();
      expect(result.results.qa).toBeDefined();
      expect(result.results.security).toBeDefined();
    });

    it('should handle failure result', () => {
      const result: WorkflowResult = {
        success: false,
        stage: 'implementation',
        results: {},
        error: 'Implementation failed',
      };

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});
