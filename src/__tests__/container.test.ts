/**
 * Unit Tests for Service Container (DI)
 *
 * Verifies container structure, singleton behavior, and service availability.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock all service modules to avoid triggering real dependencies
vi.mock('../services/session-manager.js', () => ({
  SessionManager: vi.fn(),
  sessionManager: { _type: 'SessionManager' },
}));
vi.mock('../services/workspace-snapshot.js', () => ({
  WorkspaceSnapshotService: vi.fn(),
  workspaceSnapshot: { _type: 'WorkspaceSnapshotService' },
}));
vi.mock('../services/workspace-permissions.js', () => ({
  WorkspacePermissionsService: vi.fn(),
  workspacePermissions: { _type: 'WorkspacePermissionsService' },
}));
vi.mock('../services/agent-process.service.js', () => ({
  AgentProcessService: vi.fn(),
  agentProcessService: { _type: 'AgentProcessService' },
  agentService: { _type: 'AgentProcessService' },
}));
vi.mock('../services/agent.service.js', () => ({
  AgentService: vi.fn(),
  agentService: { _type: 'AgentService' },
}));
vi.mock('../services/agent-coordination.service.js', () => ({
  AgentCoordinationService: vi.fn(),
  agentCoordinationService: { _type: 'AgentCoordinationService' },
}));
vi.mock('../services/github.js', () => ({
  GitHubService: vi.fn(),
  githubService: { _type: 'GitHubService' },
}));
vi.mock('../services/github-cli.service.js', () => ({
  GitHubCLIService: vi.fn(),
  githubCLI: { _type: 'GitHubCLIService' },
}));
vi.mock('../services/github-sync.service.js', () => ({
  GitHubSyncService: vi.fn(),
  githubSyncService: { _type: 'GitHubSyncService' },
}));
vi.mock('../services/task.service.js', () => ({
  TaskService: vi.fn(),
  taskService: { _type: 'TaskService' },
}));
vi.mock('../services/project.service.js', () => ({
  ProjectService: vi.fn(),
  projectService: { _type: 'ProjectService' },
}));
vi.mock('../services/todo.service.js', () => ({
  TodoService: vi.fn(),
  todoService: { _type: 'TodoService' },
}));
vi.mock('../services/pr-reviewer.js', () => ({
  PRReviewerService: vi.fn(),
  prReviewer: { _type: 'PRReviewerService' },
}));
vi.mock('../services/cursur.service.js', () => ({
  CursurService: vi.fn(),
  cursurService: { _type: 'CursurService' },
}));
vi.mock('../services/command-run.service.js', () => ({
  CommandRunService: vi.fn(),
  commandRunService: { _type: 'CommandRunService' },
  buildCommandKey: vi.fn(),
}));
vi.mock('../services/skill.service.js', () => ({
  SkillService: vi.fn(),
  skillService: { _type: 'SkillService' },
}));
vi.mock('../services/metrics.service.js', () => ({
  MetricsService: vi.fn(),
  metricsService: { _type: 'MetricsService' },
}));
vi.mock('../services/sync.service.js', () => ({
  SyncService: vi.fn(),
  syncService: { _type: 'SyncService' },
}));
vi.mock('../services/error-tracking.service.js', () => ({
  ErrorTrackingService: vi.fn(),
  errorTrackingService: { _type: 'ErrorTrackingService' },
}));
vi.mock('../services/knowledge-base.service.js', () => ({
  KnowledgeBaseService: vi.fn(),
  knowledgeBaseService: { _type: 'KnowledgeBaseService' },
}));
vi.mock('../adapters/WorkspaceResolverAdapter.js', () => ({
  workspaceResolver: { resolve: vi.fn(), _type: 'WorkspaceResolver' },
}));
vi.mock('../utils/logger.js', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// Import after mocks
import { getContainer, resetContainer, container } from '../container.js';

describe('ServiceContainer', () => {
  beforeEach(() => {
    resetContainer();
  });

  describe('getContainer', () => {
    it('should return a container instance', () => {
      const c = getContainer();
      expect(c).toBeDefined();
    });

    it('should return the same instance on multiple calls (singleton)', () => {
      const c1 = getContainer();
      const c2 = getContainer();
      expect(c1).toBe(c2);
    });

    it('should expose config', () => {
      const c = getContainer();
      expect(c.config).toBeDefined();
    });
  });

  describe('exported container constant', () => {
    it('should be defined', () => {
      expect(container).toBeDefined();
    });

    it('should have config', () => {
      expect(container.config).toBeDefined();
    });
  });

  describe('service availability', () => {
    const serviceNames = [
      ['sessionManager', 'SessionManager'],
      ['workspaceSnapshot', 'WorkspaceSnapshotService'],
      ['workspacePermissions', 'WorkspacePermissionsService'],
      ['agentProcess', 'AgentProcessService'],
      ['agentService', 'AgentService'],
      ['agentCoordination', 'AgentCoordinationService'],
      ['github', 'GitHubService'],
      ['githubCLI', 'GitHubCLIService'],
      ['githubSync', 'GitHubSyncService'],
      ['taskService', 'TaskService'],
      ['projectService', 'ProjectService'],
      ['todoService', 'TodoService'],
      ['prReviewer', 'PRReviewerService'],
      ['cursurService', 'CursurService'],
      ['commandRunService', 'CommandRunService'],
      ['skillService', 'SkillService'],
      ['metricsService', 'MetricsService'],
      ['syncService', 'SyncService'],
      ['errorTracking', 'ErrorTrackingService'],
      ['knowledgeBase', 'KnowledgeBaseService'],
    ] as const;

    it.each(serviceNames)('should expose %s as %s', (property, expectedType) => {
      const c = getContainer();
      const service = (c as any)[property];
      expect(service).toBeDefined();
      expect(service._type).toBe(expectedType);
    });
  });

  describe('resetContainer', () => {
    it('should create a new container after reset', () => {
      const c1 = getContainer();
      resetContainer();
      const c2 = getContainer();
      expect(c1).not.toBe(c2);
    });
  });

  describe('container.reset()', () => {
    it('should call reset without throwing', () => {
      const c = getContainer();
      expect(() => (c as any).reset?.()).not.toThrow();
    });
  });

  describe('IServiceContainer interface coverage', () => {
    it('should have all expected services plus config', () => {
      const c = getContainer();
      const keys = [
        'config', 'workspaceResolver',
        'sessionManager', 'workspaceSnapshot', 'workspacePermissions',
        'agentProcess', 'agentService', 'agentCoordination',
        'github', 'githubCLI', 'githubSync',
        'taskService', 'projectService', 'todoService',
        'prReviewer', 'cursurService', 'commandRunService',
        'skillService', 'metricsService', 'syncService',
        'errorTracking', 'knowledgeBase',
      ];
      for (const key of keys) {
        expect((c as any)[key]).toBeDefined();
      }
    });

    it('each service should be a distinct object', () => {
      const c = getContainer();
      const github = c.github;
      const task = c.taskService;
      expect(github).not.toBe(task);
    });
  });
});
