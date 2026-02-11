/**
 * Main entry point - exports all public APIs
 */

// Config
export { config, getModelConfig, getShareConfig } from './config/index.js';

// Types
export * from './types/index.js';

// Services
export { SessionManager, sessionManager } from './services/session-manager.js';
export { WorkspaceSnapshotService, workspaceSnapshot } from './services/workspace-snapshot.js';
export { WorkspacePermissionsService, workspacePermissions } from './services/workspace-permissions.js';
export { GitHubService, githubService } from './services/github.js';
export { PRReviewerService, prReviewer } from './services/pr-reviewer.js';
export { AgentProcessService as AgentService, agentProcessService as agentService } from './services/agent-process.service.js';

// Utils
export { escapeShell, execCommand } from './utils/shell.js';
export { getIssueKey, getSessionKey, generateSnapshotName, getSnapshotPath } from './utils/paths.js';
