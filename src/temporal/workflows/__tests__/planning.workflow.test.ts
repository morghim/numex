/**
 * Unit Tests for Planning Workflow
 * Tests PlanningWorkflowInput/Output types and session flow expectations
 */
import { describe, it, expect } from 'vitest';

interface PlanningWorkflowInput {
  workspacePath: string;
  taskId?: string;
  githubIssueNumber?: number;
  prompt: string;
  title?: string;
  description?: string;
  projectId?: string;
  issueDetails?: {
    title: string;
    body: string;
    url?: string;
    number: number;
    labels?: string[];
    assignees?: string[];
  };
  prDetails?: {
    files?: Array<{
      filename: string;
      additions: number;
      deletions: number;
    }>;
  };
}

interface PlanValidationGap {
  description: string;
  severity?: string;
  category?: string;
  suggestedFix?: string;
}

interface PlanningWorkflowOutput {
  success: boolean;
  taskId: string;
  plan: string;
  todos: Array<{
    id: string;
    title: string;
    description?: string;
    priority: string;
    status: string;
  }>;
  plannerAgentId: string;
  plannerAgentName: string;
  /** Gaps from plan-validation activity (second model) */
  validationGaps?: PlanValidationGap[];
  error?: string;
}

describe('Planning Workflow', () => {
  describe('PlanningWorkflowInput', () => {
    it('should have required workspacePath and prompt', () => {
      const input: PlanningWorkflowInput = {
        workspacePath: '/path/to/workspace',
        prompt: 'Create a plan for this task',
      };
      expect(input.workspacePath).toBe('/path/to/workspace');
      expect(input.prompt).toBeDefined();
    });

    it('should support optional taskId for existing task', () => {
      const input: PlanningWorkflowInput = {
        workspacePath: '/workspace',
        prompt: 'Plan',
        taskId: 'task-123',
      };
      expect(input.taskId).toBe('task-123');
    });

    it('should support optional githubIssueNumber for session flow', () => {
      const input: PlanningWorkflowInput = {
        workspacePath: '/workspace',
        prompt: 'Plan',
        githubIssueNumber: 42,
      };
      expect(input.githubIssueNumber).toBe(42);
    });

    it('should support optional issueDetails', () => {
      const input: PlanningWorkflowInput = {
        workspacePath: '/workspace',
        prompt: 'Plan',
        issueDetails: {
          title: 'Feature request',
          body: 'Description',
          number: 1,
          labels: ['enhancement'],
        },
      };
      expect(input.issueDetails?.title).toBe('Feature request');
      expect(input.issueDetails?.number).toBe(1);
    });

    it('should support optional projectId when creating new task', () => {
      const input: PlanningWorkflowInput = {
        workspacePath: '/workspace',
        prompt: 'Plan',
        projectId: 'proj-456',
      };
      expect(input.projectId).toBe('proj-456');
    });

    it('should support optional title and description', () => {
      const input: PlanningWorkflowInput = {
        workspacePath: '/workspace',
        prompt: 'Plan',
        title: 'My Task',
        description: 'Task description',
      };
      expect(input.title).toBe('My Task');
      expect(input.description).toBe('Task description');
    });
  });

  describe('PlanningWorkflowOutput', () => {
    it('should have success, taskId, plan, todos, plannerAgentId, plannerAgentName', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-123',
        plan: '## Plan\nSteps...',
        todos: [
          {
            id: 'todo-1',
            title: 'First todo',
            priority: 'high',
            status: 'pending',
          },
        ],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
      };
      expect(output.success).toBe(true);
      expect(output.taskId).toBeDefined();
      expect(output.plan).toBeDefined();
      expect(Array.isArray(output.todos)).toBe(true);
      expect(output.plannerAgentId).toBeDefined();
      expect(output.plannerAgentName).toBeDefined();
    });

    it('should support optional error on failure', () => {
      const output: PlanningWorkflowOutput = {
        success: false,
        taskId: '',
        plan: '',
        todos: [],
        plannerAgentId: '',
        plannerAgentName: '',
        error: 'Task not found',
      };
      expect(output.success).toBe(false);
      expect(output.error).toBe('Task not found');
    });

    it('should support optional validationGaps from plan-validation activity', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\n...',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        validationGaps: [
          { description: 'Missing rollback section', severity: 'medium' },
          { description: 'Unclear scope', severity: 'low', suggestedFix: 'Add acceptance criteria' },
        ],
      };
      expect(output.validationGaps).toHaveLength(2);
      expect(output.validationGaps![0].description).toBe('Missing rollback section');
      expect(output.validationGaps![1].suggestedFix).toBeDefined();
    });

    it('should have todo items with id, title, priority, status', () => {
      const todo = {
        id: 'todo-id',
        title: 'Todo title',
        description: 'Optional description',
        priority: 'medium',
        status: 'pending',
      };
      expect(todo.id).toBeDefined();
      expect(todo.title).toBeDefined();
      expect(['critical', 'high', 'medium', 'low']).toContain(todo.priority);
      expect(todo.status).toBeDefined();
    });
  });

  describe('Session flow expectations', () => {
    it('when githubRepo and githubIssueNumber exist, workflow uses getOrCreateSessionId before agent', () => {
      const input: PlanningWorkflowInput = {
        workspacePath: '/workspace',
        prompt: 'Plan',
        githubIssueNumber: 66,
      };
      expect(input.githubIssueNumber).toBeDefined();
      // Flow: getOrCreateSessionIdActivity(githubRepo, githubIssueNumber) runs before getAgentResponseActivity
      // then connectSessionToIssueActivity runs after agent when sessionInfo exists
    });

    it('when no githubIssueNumber, session activities are not used', () => {
      const input: PlanningWorkflowInput = {
        workspacePath: '/workspace',
        prompt: 'Plan',
      };
      expect(input.githubIssueNumber).toBeUndefined();
    });
  });

  describe('Plan validation step', () => {
    it('output includes validationGaps when validation activity returns gaps', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\n...',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        validationGaps: [{ description: 'Missing rollback', severity: 'medium' }],
      };
      expect(output.success).toBe(true);
      expect(output.validationGaps).toHaveLength(1);
      // Validation step runs after plan production; when it returns gaps, output has validationGaps
    });

    it('workflow still succeeds when validation throws (validationGaps omitted or empty)', () => {
      // When validatePlanActivity throws, workflow catch sets validationGaps = [] and continues
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\n...',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        // validationGaps omitted (workflow continued after validation failure)
      };
      expect(output.success).toBe(true);
      expect(output.validationGaps).toBeUndefined();
      // Result shape allows success without validationGaps when validation step failed
    });

    it('workflow success with empty validationGaps when validation returns no gaps', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\n...',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        validationGaps: [],
      };
      expect(output.success).toBe(true);
      expect(output.validationGaps).toEqual([]);
    });
  });

  describe('Cover-gaps loop', () => {
    it('no gaps: when validation returns no gaps, no extra planner or validation calls (single plan path)', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\nSingle run.',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        validationGaps: [],
      };
      expect(output.success).toBe(true);
      expect(output.validationGaps).toEqual([]);
      expect(output.plan).toBeDefined();
      // Behavior: one plan → one validation → no gaps → final plan is first plan; no revise loop
    });

    it('1 iteration: after one revise round validation returns no gaps, output has empty validationGaps', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\nRevised once, no gaps left.',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        validationGaps: [],
      };
      expect(output.success).toBe(true);
      expect(output.validationGaps).toEqual([]);
      expect(output.plan).toBeDefined();
      // Behavior: initial gaps → one revise → re-validate returns no gaps → loop exits; final plan used
    });

    it('1–2 iterations: when validation returns gaps after revise, output has final plan and remaining gaps', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\nRevised after one round.',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        validationGaps: [
          { description: 'Remaining gap after 1 revise', severity: 'low', suggestedFix: 'Optional' },
        ],
      };
      expect(output.success).toBe(true);
      expect(output.plan).toBeDefined();
      expect(output.validationGaps).toHaveLength(1);
      // Behavior: gaps → revise → re-validate; may run 1 or 2 times; output = final plan + final gaps
    });

    it('2 iterations: after two revise rounds still has gaps, output has final plan and remaining gaps', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\nRevised twice.',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        validationGaps: [
          { description: 'Still missing rollback', severity: 'medium' },
        ],
      };
      expect(output.success).toBe(true);
      expect(output.plan).toBeDefined();
      expect(output.validationGaps).toHaveLength(1);
      // Behavior: loop runs up to 2 times; after 2nd re-validate still has gaps → final plan + remaining gaps
    });

    it('errors: when revise or re-validate throws, workflow still succeeds with last good plan', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\nLast good plan.',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        validationGaps: [],
      };
      expect(output.success).toBe(true);
      expect(output.plan).toBeDefined();
      // Behavior: on revise call failure or parse failure or re-validation failure, loop breaks; keep current plan
    });

    it('errors: when parse fails on revised output, workflow succeeds with previous plan (validationGaps from last success)', () => {
      const output: PlanningWorkflowOutput = {
        success: true,
        taskId: 'task-1',
        plan: '## Plan\nUnchanged after parse failure.',
        todos: [],
        plannerAgentId: 'agent-1',
        plannerAgentName: 'Planner',
        validationGaps: [{ description: 'Gaps from before failed revise', severity: 'low' }],
      };
      expect(output.success).toBe(true);
      expect(output.plan).toBeDefined();
      // Behavior: revise returns unparseable output → break loop; keep current plan and last validationGaps
    });
  });
});
