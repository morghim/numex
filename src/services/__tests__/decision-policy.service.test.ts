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
});
