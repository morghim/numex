/**
 * Configuration module - centralizes all environment variables and defaults
 */

import { join } from 'path';

export const config = {
  // Server configuration
  port: parseInt(process.env.PORT || '8081', 10),
  apiPort: parseInt(process.env.API_PORT || '3001', 10),
  
  // Workspace configuration
  workspacePath: process.env.WORKSPACE_PATH || '/home/github/numrh-platform',
  workspacesDir: process.env.WORKSPACES_DIR || (process.env.DOCKER_CONTAINER ? '/workspaces' : join(process.cwd(), 'workspaces')),
  snapshotsDir: process.env.SNAPSHOTS_DIR || join(process.cwd(), 'workspace-snapshots'),
  
  // Session storage
  sessionsFile: process.env.SESSIONS_FILE || join(process.cwd(), 'sessions.json'),
  
  // Agent configuration
  agentCmd: process.env.AGENT_CMD || '/home/github/.local/bin/agent',
  
  // GitHub configuration
  githubToken: process.env.TOKEN,
  githubWebhookSecret: process.env.GITHUB_WEBHOOK_SECRET,
  shareUrl: process.env.SHARE_URL || (process.env.NODE_ENV === 'development' ? 'https://dev.opencode.ai' : 'https://opencode.ai'),
  
  // OpenCode configuration
  opencodeHost: process.env.OPENCODE_HOST || '127.0.0.1',
  opencodePort: parseInt(process.env.OPENCODE_PORT || '4096', 10),
  
  // Model configuration
  model: process.env.MODEL,
  agent: process.env.AGENT,
  
  // Share configuration
  share: process.env.SHARE,
} as const;

/**
 * Get model configuration
 */
export function getModelConfig() {
  const value = config.model;
  if (!value) {
    throw new Error('Environment variable "MODEL" is not set');
  }

  const [providerID, ...rest] = value.split('/');
  const modelID = rest.join('/');

  if (!providerID?.length || !modelID.length) {
    throw new Error(`Invalid model ${value}. Model must be in the format "provider/model".`);
  }
  
  return { providerID, modelID };
}

/**
 * Get share configuration
 */
export function getShareConfig(): boolean | undefined {
  const value = config.share;
  if (!value) return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`Invalid share value: ${value}. Share must be a boolean.`);
}
