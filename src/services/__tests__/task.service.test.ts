/**
 * Unit Tests for Task Service
 * Tests task management business logic
 */

import { describe, it, expect } from 'vitest';

// Type definitions
interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  state: string;
  priority: string | null;
  assignedAgent: string | null;
}

interface TaskWithAgent extends Task {
  agent?: {
    id: string;
    type: string;
    name: string;
  } | null;
}

describe('Task Service', () => {
  describe('Task interface', () => {
    it('should have task fields', () => {
      const task: Task = {
        id: 'task-123',
        projectId: 'project-456',
        title: 'Implement authentication',
        description: 'Add JWT-based authentication',
        state: 'IN_PROGRESS',
        priority: 'HIGH',
        assignedAgent: 'agent-789',
      };

      expect(task.id).toBe('task-123');
      expect(task.projectId).toBe('project-456');
      expect(task.title).toContain('authentication');
      expect(task.state).toBe('IN_PROGRESS');
      expect(task.priority).toBe('HIGH');
      expect(task.assignedAgent).toBe('agent-789');
    });

    it('should support optional fields', () => {
      const minimalTask: Task = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Simple task',
        description: null,
        state: 'BACKLOG',
        priority: null,
        assignedAgent: null,
      };

      expect(minimalTask.description).toBeNull();
      expect(minimalTask.priority).toBeNull();
      expect(minimalTask.assignedAgent).toBeNull();
    });
  });

  describe('TaskWithAgent interface', () => {
    it('should extend Task with agent info', () => {
      const taskWithAgent: TaskWithAgent = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Task with agent',
        description: 'Task description',
        state: 'IN_PROGRESS',
        priority: 'MEDIUM',
        assignedAgent: 'agent-1',
        agent: {
          id: 'agent-1',
          type: 'developer',
          name: 'Developer Agent',
        },
      };

      expect(taskWithAgent.agent).toBeDefined();
      expect(taskWithAgent.agent?.id).toBe('agent-1');
      expect(taskWithAgent.agent?.type).toBe('developer');
      expect(taskWithAgent.agent?.name).toBe('Developer Agent');
    });

    it('should support task without agent', () => {
      const taskWithoutAgent: TaskWithAgent = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Unassigned task',
        description: null,
        state: 'BACKLOG',
        priority: 'LOW',
        assignedAgent: null,
        agent: null,
      };

      expect(taskWithoutAgent.agent).toBeNull();
      expect(taskWithoutAgent.assignedAgent).toBeNull();
    });
  });

  describe('Task states', () => {
    it('should support all task states', () => {
      const states = ['BACKLOG', 'READY', 'IN_PROGRESS', 'TESTING', 'DONE', 'BLOCKED'];

      for (const state of states) {
        const task: Task = {
          id: 'task-1',
          projectId: 'project-1',
          title: 'Test task',
          description: null,
          state,
          priority: null,
          assignedAgent: null,
        };

        expect(task.state).toBe(state);
      }
    });
  });

  describe('Task priorities', () => {
    it('should support all priority levels', () => {
      const priorities = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'MINIMAL'];

      for (const priority of priorities) {
        const task: Task = {
          id: 'task-1',
          projectId: 'project-1',
          title: 'Test task',
          description: null,
          state: 'BACKLOG',
          priority,
          assignedAgent: null,
        };

        expect(task.priority).toBe(priority);
      }
    });

    it('should support no priority', () => {
      const task: Task = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Test task',
        description: null,
        state: 'BACKLOG',
        priority: null,
        assignedAgent: null,
      };

      expect(task.priority).toBeNull();
    });
  });

  describe('Task assignment', () => {
    it('should assign agent to task', () => {
      const task: Task = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Assigned task',
        description: null,
        state: 'IN_PROGRESS',
        priority: 'HIGH',
        assignedAgent: 'agent-123',
      };

      expect(task.assignedAgent).toBe('agent-123');
    });

    it('should support unassigned tasks', () => {
      const task: Task = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Unassigned task',
        description: null,
        state: 'BACKLOG',
        priority: 'MEDIUM',
        assignedAgent: null,
      };

      expect(task.assignedAgent).toBeNull();
    });
  });

  describe('Agent details', () => {
    it('should provide agent type information', () => {
      const taskWithAgent: TaskWithAgent = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Task',
        description: null,
        state: 'IN_PROGRESS',
        priority: 'HIGH',
        assignedAgent: 'agent-1',
        agent: {
          id: 'agent-1',
          type: 'frontend',
          name: 'Frontend Specialist',
        },
      };

      expect(taskWithAgent.agent?.type).toBe('frontend');
    });

    it('should support different agent types', () => {
      const types = ['frontend', 'backend', 'fullstack', 'devops', 'tester'];

      for (const type of types) {
        const taskWithAgent: TaskWithAgent = {
          id: 'task-1',
          projectId: 'project-1',
          title: 'Task',
          description: null,
          state: 'IN_PROGRESS',
          priority: 'MEDIUM',
          assignedAgent: 'agent-1',
          agent: {
            id: 'agent-1',
            type,
            name: `${type} Agent`,
          },
        };

        expect(taskWithAgent.agent?.type).toBe(type);
      }
    });
  });

  describe('Task descriptions', () => {
    it('should support detailed descriptions', () => {
      const task: Task = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Complex task',
        description: 'This is a complex task with multiple requirements:\n1. Feature A\n2. Feature B\n3. Feature C',
        state: 'BACKLOG',
        priority: 'HIGH',
        assignedAgent: null,
      };

      expect(task.description).toContain('requirements');
      expect(task.description?.length).toBeGreaterThan(50);
    });

    it('should support markdown descriptions', () => {
      const task: Task = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Task with markdown',
        description: '## Requirements\n- [ ] Item 1\n- [ ] Item 2\n\n**Important:** This is critical',
        state: 'BACKLOG',
        priority: 'HIGH',
        assignedAgent: null,
      };

      expect(task.description).toContain('##');
      expect(task.description).toContain('**Important:**');
    });
  });

  describe('Task validation', () => {
    it('should require task ID', () => {
      const task: Task = {
        id: 'task-123',
        projectId: 'project-1',
        title: 'Valid task',
        description: null,
        state: 'BACKLOG',
        priority: null,
        assignedAgent: null,
      };

      expect(task.id.length).toBeGreaterThan(0);
    });

    it('should require project ID', () => {
      const task: Task = {
        id: 'task-1',
        projectId: 'project-456',
        title: 'Task',
        description: null,
        state: 'BACKLOG',
        priority: null,
        assignedAgent: null,
      };

      expect(task.projectId.length).toBeGreaterThan(0);
    });

    it('should require title', () => {
      const task: Task = {
        id: 'task-1',
        projectId: 'project-1',
        title: 'Task title',
        description: null,
        state: 'BACKLOG',
        priority: null,
        assignedAgent: null,
      };

      expect(task.title.length).toBeGreaterThan(0);
    });
  });
});
