/**
 * Event-driven automation types (Issue #88)
 * Factory pattern: event type → handler; per-workspace enable/disable.
 */

/** Pre-review tools to run before agent PR review. */
export interface PreReviewToolsConfig {
  eslint?: boolean;
  semgrep?: boolean;
}

/** How to remediate security findings. */
export type AutoRemediateSecurity = 'issue' | 'pr_comment' | 'block';

/** Per-workspace automation settings. Stored in project.config JSON. */
export interface WorkspaceAutomationConfig {
  /** When true, on GitHub Actions failure (workflow_run/check_suite) create an issue to fix when it looks like a code problem. */
  actionFailureToIssue?: boolean;
  /** When true, automatically start PR review workflow when a PR is opened. */
  autoReviewOnPR?: boolean;
  /** When true, re-run PR review when new commits are pushed (synchronize). */
  autoReReviewOnPush?: boolean;
  /** Minimum ms between starting a review for the same PR (dedup/cooldown). Default 300000. */
  reviewCooldownMs?: number;
  /** When true, start pr-fix workflow when a human submits "changes requested" on a PR. */
  autoFixOnReviewChanges?: boolean;
  /** When true, merge PR when agent approved and (optionally) CI green. Optional P2. */
  autoMergeOnApproval?: boolean;
  /** Pre-review tools to run before agent (ESLint, Semgrep). */
  preReviewTools?: PreReviewToolsConfig;
  /** When true, run security scan (SAST + SCA + secrets) on PR open/sync. */
  securityScanOnPR?: boolean;
  /** When true, run dependency audit on PR. */
  dependencyAuditOnPR?: boolean;
  /** When true, run secrets scan on push. */
  secretsScanOnPush?: boolean;
  /** When true, run container scan when image is built. */
  containerScanOnBuild?: boolean;
  /** How to remediate security findings: create issue, comment on PR, or block merge. */
  autoRemediateSecurity?: AutoRemediateSecurity;
  /** When true, use agent to run build/lint/test and fix instead of static commands (verify-fix loop). */
  verifyViaAgent?: boolean;
  /** When true, start planning workflow when an issue is opened (no label required). */
  autoPlanOnIssueOpen?: boolean;
  /** Label names that trigger auto-planning when added to an issue (e.g. ["plan:ready"]). Empty/absent = use default ["ready","agent:ready","ready:agent"] for agent workflow only. */
  autoPlanOnLabel?: string[];
  /** When true, run PR review when PR transitions to ready_for_review (not draft). */
  autoReviewOnReadyForReview?: boolean;
  /** When true, on CI failure (workflow_run/check_suite) for a PR branch, start build-and-fix workflow. */
  autoFixOnCIFailure?: boolean;
  /** When true, on discussion/discussion_comment with linked issue, optionally trigger proceed-to-plan. Phase 3. */
  autoDiscoverFromDiscussion?: boolean;
}

/** Per-workspace verify config: script path/command and optional custom agent prompt for fallback. */
export interface VerifyConfig {
  /** Path relative to workspace root or a command string (e.g. "./scripts/verify.sh" or "pnpm run ci"). */
  script?: string;
  /** When no script is set and agent verify is used, this prompt is passed to the agent; null/absent = default prompt. */
  agentPrompt?: string | null;
}

/** Default: all automations disabled. */
export const DEFAULT_WORKSPACE_AUTOMATION_CONFIG: WorkspaceAutomationConfig = {
  actionFailureToIssue: false,
  autoReviewOnPR: false,
  autoReReviewOnPush: false,
  reviewCooldownMs: 300_000,
  autoFixOnReviewChanges: false,
  autoMergeOnApproval: false,
  securityScanOnPR: false,
  dependencyAuditOnPR: false,
  secretsScanOnPush: false,
  containerScanOnBuild: false,
  autoPlanOnIssueOpen: false,
  autoPlanOnLabel: undefined,
  autoReviewOnReadyForReview: false,
  autoFixOnCIFailure: false,
  autoDiscoverFromDiscussion: false,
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
