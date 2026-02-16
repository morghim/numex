/**
 * Event-driven automation types (Issue #88)
 * Factory pattern: event type → handler; per-workspace enable/disable.
 */

/** Per-workspace automation settings. Stored in project.config JSON. */
export interface WorkspaceAutomationConfig {
  /** When true, on GitHub Actions failure (workflow_run/check_suite) create an issue to fix when it looks like a code problem. */
  actionFailureToIssue?: boolean;
}

/** Default: all automations disabled. */
export const DEFAULT_WORKSPACE_AUTOMATION_CONFIG: WorkspaceAutomationConfig = {
  actionFailureToIssue: false,
};

/** Context passed to automation handlers (logical view). */
export interface AutomationContext {
  /** Repository full name (owner/repo). */
  repo: string;
  /** Workspace path when handling workspace-scoped webhook; undefined for global webhook. */
  workspacePath?: string;
  /** Resolved per-workspace automation config (defaults applied). */
  automation: WorkspaceAutomationConfig;
}

/**
 * Actual handler signature used by the registry: (payload, workspacePath?).
 * Handlers receive the raw webhook body and optional workspace path; they resolve
 * config inside (e.g. getWorkspaceAutomationConfig(workspacePath) or getProjectByGithubRepo(repo)).
 * See route-handlers.ts createAsyncEventRouteHandler and action-failure-to-issue.handler.ts.
 */
export type AsyncPayloadHandler = (
  payload: unknown,
  workspacePath?: string
) => Promise<void> | void;

/** Handler for a GitHub webhook event. Receives parsed body and context; may run async. */
export type GitHubEventAutomationHandler = (
  payload: unknown,
  context: AutomationContext
) => Promise<void> | void;
