import { describe, expect, it } from 'vitest';
import type { Task } from '../../database/repositories/task.repository.js';
import { decisionPolicyService } from '../decision-policy.service.js';

function createTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    projectId: 'project-1',
    githubItemId: null,
    githubIssueNumber: 101,
    title: 'Implement API handler',
    description: 'Add endpoint and tests',
    state: 'in_progress',
    priority: 'HIGH',
    assignedAgent: null,
    workspacePath: null,
    sessionId: null,
    filesToModify: ['src/api/routes/example.ts'],
    filesToRead: ['src/services/example.service.ts'],
    filesToIgnore: [],
    dependencies: [],
    blockers: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('DecisionPolicyService', () => {
  it('returns a contract-valid decision with routing', () => {
    const result = decisionPolicyService.evaluate({
      task: createTask(),
      candidateAgentId: 'agent-1',
      candidateAgentScore: 12,
      matchedSkillIds: ['skill-a', 'skill-b'],
    });

    expect(result.selectedAgentId).toBe('agent-1');
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(1);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
    expect(result.routing).toHaveLength(5);
    expect(result.routing.map((r) => r.stage)).toEqual(['triage', 'planning', 'coding', 'review', 'planValidation']);
    expect(result.traceId).toMatch(/^decision-/);
  });

  it('requires escalation when no agent is selected', () => {
    const result = decisionPolicyService.evaluate({
      task: createTask({ title: 'Security migration', description: 'critical auth database migration' }),
      candidateAgentId: null,
      candidateAgentScore: 0.1,
      matchedSkillIds: [],
    });

    expect(result.requiresEscalation).toBe(true);
    expect(result.escalationReason).toBe('no-agent-selected');
  });

  it('escalates for high-risk tasks even with an agent', () => {
    const result = decisionPolicyService.evaluate({
      task: createTask({
        title: 'Production security migration deploy',
        description: 'security auth payment migration deploy temporal worker database schema',
        filesToModify: new Array(12).fill('src/critical/file.ts'),
        dependencies: ['dep-a', 'dep-b', 'dep-c'],
        blockers: ['block-a'],
      }),
      candidateAgentId: 'agent-risky',
      candidateAgentScore: 3,
      matchedSkillIds: ['skill-1'],
    });

    expect(result.scoreBreakdown.risk).toBeGreaterThan(0.78);
    expect(result.requiresEscalation).toBe(true);
    expect(result.escalationReason).toBe('high-risk');
  });

  it('uses priority low and medium in impact and urgency', () => {
    const lowResult = decisionPolicyService.evaluate({
      task: createTask({ priority: 'LOW', title: 'Minor tweak', description: 'small' }),
      candidateAgentId: 'agent-1',
      candidateAgentScore: 0.8,
      matchedSkillIds: ['s1'],
    });
    expect(lowResult.selectedAgentId).toBe('agent-1');
    expect(lowResult.scoreBreakdown.impact).toBeLessThanOrEqual(1);

    const mediumResult = decisionPolicyService.evaluate({
      task: createTask({ priority: 'MEDIUM', title: 'Add feature' }),
      candidateAgentId: 'agent-2',
      candidateAgentScore: 0.6,
      matchedSkillIds: [],
    });
    expect(mediumResult.selectedAgentId).toBe('agent-2');
  });

  it('normalizes agent score above 1 into [0,1]', () => {
    const result = decisionPolicyService.evaluate({
      task: createTask(),
      candidateAgentId: 'agent-1',
      candidateAgentScore: 25,
      matchedSkillIds: ['s1'],
    });
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(1);
  });

  it('handles non-finite candidateAgentScore as 0', () => {
    const result = decisionPolicyService.evaluate({
      task: createTask(),
      candidateAgentId: 'agent-1',
      candidateAgentScore: NaN,
      matchedSkillIds: ['s1'],
    });
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(1);
  });

  it('handles undefined candidateAgentScore as 0', () => {
    const result = decisionPolicyService.evaluate({
      task: createTask(),
      candidateAgentId: 'agent-1',
      matchedSkillIds: [],
    });
    expect(result.confidence).toBeGreaterThanOrEqual(0);
  });

  it('handles task with undefined filesToModify, filesToRead, dependencies, blockers and empty description', () => {
    const result = decisionPolicyService.evaluate({
      task: createTask({
        filesToModify: undefined,
        filesToRead: undefined,
        dependencies: undefined,
        blockers: undefined,
        description: undefined,
        title: 'Minimal task',
      }),
      candidateAgentId: 'agent-1',
      candidateAgentScore: 0.5,
      matchedSkillIds: [],
    });
    expect(result.selectedAgentId).toBe('agent-1');
    expect(result.scoreBreakdown.risk).toBeGreaterThanOrEqual(0);
    expect(result.scoreBreakdown.cost).toBeGreaterThanOrEqual(0);
  });
});
