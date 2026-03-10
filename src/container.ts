/**
 * Service Container (Dependency Injection)
 *
 * Centralizes service access. Services are imported as singletons and exposed
 * through a unified interface, making it easy to mock the entire container
 * in tests.
 *
 * Usage (new code):
 *   import { container } from './container.js';
 *   const github = container.github;
 *
 * Benefits:
 * - Testable: mock the container to swap any service.
 * - Explicit: all dependencies visible in one place.
 * - Pluggable: swap implementations without touching consumers.
 */

import { config } from './config/index.js';
import { logger } from './utils/logger.js';

// Import singleton instances from each service module
import { sessionManager } from './services/session-manager.js';
import { workspaceSnapshot } from './services/workspace-snapshot.js';
import { workspacePermissions } from './services/workspace-permissions.js';
import { agentProcessService } from './services/agent-process.service.js';
import { agentService } from './services/agent.service.js';
import { agentCoordinationService } from './services/agent-coordination.service.js';
import { githubService } from './services/github.js';
import { githubCLI } from './services/github-cli.service.js';
import { githubSyncService } from './services/github-sync.service.js';
import { taskService } from './services/task.service.js';
import { projectService } from './services/project.service.js';
import { todoService } from './services/todo.service.js';
import { prReviewer } from './services/pr-reviewer.js';
import { cursurService } from './services/cursur.service.js';
import { commandRunService } from './services/command-run.service.js';
import { skillService } from './services/skill.service.js';
import { metricsService } from './services/metrics.service.js';
import { syncService } from './services/sync.service.js';
import { errorTrackingService } from './services/error-tracking.service.js';
import { knowledgeBaseService } from './services/knowledge-base.service.js';
import { workspaceResolver } from './adapters/WorkspaceResolverAdapter.js';

import type { IWorkspaceResolver } from './ports/IWorkspaceResolver.js';
import type { SessionManager } from './services/session-manager.js';
import type { WorkspaceSnapshotService } from './services/workspace-snapshot.js';
import type { WorkspacePermissionsService } from './services/workspace-permissions.js';
import type { AgentProcessService } from './services/agent-process.service.js';
import type { AgentService } from './services/agent.service.js';
import type { AgentCoordinationService } from './services/agent-coordination.service.js';
import type { GitHubService } from './services/github.js';
import type { GitHubCLIService } from './services/github-cli.service.js';
import type { GitHubSyncService } from './services/github-sync.service.js';
import type { TaskService } from './services/task.service.js';
import type { ProjectService } from './services/project.service.js';
import type { TodoService } from './services/todo.service.js';
import type { PRReviewerService } from './services/pr-reviewer.js';
import type { CursurService } from './services/cursur.service.js';
import type { CommandRunService } from './services/command-run.service.js';
import type { SkillService } from './services/skill.service.js';
import type { MetricsService } from './services/metrics.service.js';
import type { SyncService } from './services/sync.service.js';
import type { ErrorTrackingService } from './services/error-tracking.service.js';
import type { KnowledgeBaseService } from './services/knowledge-base.service.js';

/**
 * Service container interface — lists all available services.
 * Add new services here as the codebase grows.
 */
export interface IServiceContainer {
  readonly config: typeof config;

  /** Port: resolve workspace path from repo (implemented by WorkspaceResolverAdapter). */
  readonly workspaceResolver: IWorkspaceResolver;

  // Core services
  readonly sessionManager: SessionManager;
  readonly workspaceSnapshot: WorkspaceSnapshotService;
  readonly workspacePermissions: WorkspacePermissionsService;

  // Agent services
  readonly agentProcess: AgentProcessService;
  readonly agentService: AgentService;
  readonly agentCoordination: AgentCoordinationService;

  // GitHub services
  readonly github: GitHubService;
  readonly githubCLI: GitHubCLIService;
  readonly githubSync: GitHubSyncService;

  // Task / Project services
  readonly taskService: TaskService;
  readonly projectService: ProjectService;
  readonly todoService: TodoService;

  // PR services
  readonly prReviewer: PRReviewerService;

  // Other services
  readonly cursurService: CursurService;
  readonly commandRunService: CommandRunService;
  readonly skillService: SkillService;
  readonly metricsService: MetricsService;
  readonly syncService: SyncService;
  readonly errorTracking: ErrorTrackingService;
  readonly knowledgeBase: KnowledgeBaseService;
}

/**
 * Concrete service container.
 * Wraps singleton instances in a unified interface.
 */
class ServiceContainer implements IServiceContainer {
  readonly config = config;
  readonly workspaceResolver: IWorkspaceResolver = workspaceResolver;

  // Core services
  readonly sessionManager = sessionManager;
  readonly workspaceSnapshot = workspaceSnapshot;
  readonly workspacePermissions = workspacePermissions;

  // Agent services
  readonly agentProcess = agentProcessService;
  readonly agentService = agentService;
  readonly agentCoordination = agentCoordinationService;

  // GitHub services
  readonly github = githubService;
  readonly githubCLI = githubCLI;
  readonly githubSync = githubSyncService;

  // Task / Project services
  readonly taskService = taskService;
  readonly projectService = projectService;
  readonly todoService = todoService;

  // PR services
  readonly prReviewer = prReviewer;

  // Other services
  readonly cursurService = cursurService;
  readonly commandRunService = commandRunService;
  readonly skillService = skillService;
  readonly metricsService = metricsService;
  readonly syncService = syncService;
  readonly errorTracking = errorTrackingService;
  readonly knowledgeBase = knowledgeBaseService;

  /**
   * Reset (for testing compatibility — creates a fresh container).
   */
  reset(): void {
    logger.debug('Service container reset requested');
  }
}

// Singleton container instance
let _instance: ServiceContainer | null = null;

/**
 * Get the global service container instance.
 */
export function getContainer(): IServiceContainer {
  if (!_instance) {
    _instance = new ServiceContainer();
  }
  return _instance;
}

/**
 * Reset the global container (for testing).
 */
export function resetContainer(): void {
  _instance = null;
}

/**
 * Global container instance.
 * Import this for quick access: `import { container } from './container.js'`
 */
export const container = getContainer();
