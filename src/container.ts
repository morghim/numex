/**
 * Service Container (Dependency Injection)
 *
 * Centralizes service instantiation and wiring. Services receive their
 * dependencies via constructor parameters instead of importing singletons.
 *
 * Usage (new code):
 *   import { container } from './container.js';
 *   const github = container.github;
 *
 * Legacy singleton exports (e.g. `agentService`, `githubService`) remain
 * available and forward to this container. Migration is gradual.
 *
 * Benefits:
 * - Testable: swap any service with a mock by overriding the container.
 * - Explicit: all dependencies visible in one place.
 * - Pluggable: swap implementations without touching consumers.
 */

import { config } from './config/index.js';
import { logger } from './utils/logger.js';

// Lazy-loaded service instances (created on first access)
let _instance: ServiceContainer | null = null;

/**
 * Service container interface — lists all available services.
 * Add new services here as the codebase grows.
 */
export interface IServiceContainer {
  readonly config: typeof config;

  // Core services
  readonly sessionManager: import('./services/session-manager.js').SessionManager;
  readonly workspaceSnapshot: import('./services/workspace-snapshot.js').WorkspaceSnapshotService;
  readonly workspacePermissions: import('./services/workspace-permissions.js').WorkspacePermissionsService;

  // Agent services
  readonly agentProcess: import('./services/agent-process.service.js').AgentProcessService;
  readonly agentService: import('./services/agent.service.js').AgentService;
  readonly agentCoordination: import('./services/agent-coordination.service.js').AgentCoordinationService;

  // GitHub services
  readonly github: import('./services/github.js').GitHubService;
  readonly githubCLI: import('./services/github-cli.service.js').GitHubCLIService;
  readonly githubSync: import('./services/github-sync.service.js').GitHubSyncService;

  // Task / Project services
  readonly taskService: import('./services/task.service.js').TaskService;
  readonly projectService: import('./services/project.service.js').ProjectService;
  readonly todoService: import('./services/todo.service.js').TodoService;

  // PR services
  readonly prReviewer: import('./services/pr-reviewer.js').PRReviewerService;

  // Other services
  readonly cursurService: import('./services/cursur.service.js').CursurService;
  readonly commandRunService: import('./services/command-run.service.js').CommandRunService;
  readonly skillService: import('./services/skill.service.js').SkillService;
  readonly metricsService: import('./services/metrics.service.js').MetricsService;
  readonly syncService: import('./services/sync.service.js').SyncService;
  readonly errorTracking: import('./services/error-tracking.service.js').ErrorTrackingService;
  readonly knowledgeBase: import('./services/knowledge-base.service.js').KnowledgeBaseService;
}

/**
 * Concrete service container.
 * Uses lazy initialization — services are created only when first accessed.
 */
class ServiceContainer implements IServiceContainer {
  readonly config = config;

  // Cache for lazy-loaded instances
  private _cache: Record<string, any> = {};

  private lazy<T>(key: string, factory: () => T): T {
    if (!this._cache[key]) {
      this._cache[key] = factory();
    }
    return this._cache[key] as T;
  }

  get sessionManager() {
    return this.lazy('sessionManager', () => {
      const { SessionManager } = require('./services/session-manager.js');
      return new SessionManager();
    });
  }

  get workspaceSnapshot() {
    return this.lazy('workspaceSnapshot', () => {
      const { WorkspaceSnapshotService } = require('./services/workspace-snapshot.js');
      return new WorkspaceSnapshotService();
    });
  }

  get workspacePermissions() {
    return this.lazy('workspacePermissions', () => {
      const { WorkspacePermissionsService } = require('./services/workspace-permissions.js');
      return new WorkspacePermissionsService();
    });
  }

  get agentProcess() {
    return this.lazy('agentProcess', () => {
      const { AgentProcessService } = require('./services/agent-process.service.js');
      return new AgentProcessService();
    });
  }

  get agentService() {
    return this.lazy('agentService', () => {
      const { AgentService } = require('./services/agent.service.js');
      return new AgentService();
    });
  }

  get agentCoordination() {
    return this.lazy('agentCoordination', () => {
      const { AgentCoordinationService } = require('./services/agent-coordination.service.js');
      return new AgentCoordinationService();
    });
  }

  get github() {
    return this.lazy('github', () => {
      const { GitHubService } = require('./services/github.js');
      return new GitHubService();
    });
  }

  get githubCLI() {
    return this.lazy('githubCLI', () => {
      const { GitHubCLIService } = require('./services/github-cli.service.js');
      return new GitHubCLIService();
    });
  }

  get githubSync() {
    return this.lazy('githubSync', () => {
      const { GitHubSyncService } = require('./services/github-sync.service.js');
      return new GitHubSyncService();
    });
  }

  get taskService() {
    return this.lazy('taskService', () => {
      const { TaskService } = require('./services/task.service.js');
      return new TaskService();
    });
  }

  get projectService() {
    return this.lazy('projectService', () => {
      const { ProjectService } = require('./services/project.service.js');
      return new ProjectService();
    });
  }

  get todoService() {
    return this.lazy('todoService', () => {
      const { TodoService } = require('./services/todo.service.js');
      return new TodoService();
    });
  }

  get prReviewer() {
    return this.lazy('prReviewer', () => {
      const { PRReviewerService } = require('./services/pr-reviewer.js');
      return new PRReviewerService();
    });
  }

  get cursurService() {
    return this.lazy('cursurService', () => {
      const { CursurService } = require('./services/cursur.service.js');
      return new CursurService();
    });
  }

  get commandRunService() {
    return this.lazy('commandRunService', () => {
      const { CommandRunService } = require('./services/command-run.service.js');
      return new CommandRunService();
    });
  }

  get skillService() {
    return this.lazy('skillService', () => {
      const { SkillService } = require('./services/skill.service.js');
      return new SkillService();
    });
  }

  get metricsService() {
    return this.lazy('metricsService', () => {
      const { MetricsService } = require('./services/metrics.service.js');
      return new MetricsService();
    });
  }

  get syncService() {
    return this.lazy('syncService', () => {
      const { SyncService } = require('./services/sync.service.js');
      return new SyncService();
    });
  }

  get errorTracking() {
    return this.lazy('errorTracking', () => {
      const { ErrorTrackingService } = require('./services/error-tracking.service.js');
      return new ErrorTrackingService();
    });
  }

  get knowledgeBase() {
    return this.lazy('knowledgeBase', () => {
      const { KnowledgeBaseService } = require('./services/knowledge-base.service.js');
      return new KnowledgeBaseService();
    });
  }

  /**
   * Reset all cached instances (useful for testing).
   */
  reset(): void {
    this._cache = {};
    logger.debug('Service container reset');
  }
}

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
  if (_instance) {
    _instance.reset();
  }
  _instance = null;
}

/**
 * Global container instance.
 * Import this for quick access: `import { container } from './container.js'`
 */
export const container = getContainer();
