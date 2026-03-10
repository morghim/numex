/**
 * Configuration module - centralizes all environment variables and defaults
 */

import { join } from 'path';

export const config = {
  // Server configuration
  port: parseInt(process.env.PORT || '8081', 10),
  apiPort: parseInt(process.env.API_PORT || '3001', 10),
  
  // Workspace configuration
  workspacePath: process.env.WORKSPACE_PATH || process.cwd(),
  workspacesDir: process.env.WORKSPACES_DIR || (process.env.DOCKER_CONTAINER ? '/workspaces' : join(process.cwd(), 'workspaces')),
  snapshotsDir: process.env.SNAPSHOTS_DIR || join(process.cwd(), 'workspace-snapshots'),
  
  // Session storage
  sessionsFile: process.env.SESSIONS_FILE || join(process.cwd(), 'sessions.json'),
  
  // Agent configuration
  agentCmd: process.env.AGENT_CMD || '/usr/local/bin/agent',
  
  // GitHub configuration
  githubToken: process.env.GITHUB_TOKEN || process.env.TOKEN,
  githubReviewToken: process.env.GITHUB_REVIEW_TOKEN || process.env.GITHUB_TOKEN || process.env.TOKEN, // Falls back to main token if not set
  githubWebhookSecret: process.env.GITHUB_WEBHOOK_SECRET,
  allowInsecureWebhookVerification: process.env.ALLOW_INSECURE_WEBHOOKS === 'true',
  shareUrl: process.env.SHARE_URL || (process.env.NODE_ENV === 'development' ? 'https://dev.opencode.ai' : 'https://opencode.ai'),
  
  // OpenCode configuration
  opencodeHost: process.env.OPENCODE_HOST || '127.0.0.1',
  opencodePort: parseInt(process.env.OPENCODE_PORT || '4096', 10),
  
  // Issue #90: Discussion phase — when true, non-command issue comments get agent Q&A reply. Set ENABLE_DISCUSSION_QA=false to disable.
  enableDiscussionQa: process.env.ENABLE_DISCUSSION_QA !== 'false',
  // Issue #90: Optional agent type for discussion/Q&A (e.g. "discussion", "qa"). When set, agent resolution uses this type (getAgentByType); if not set or agent not found, Q&A uses default behavior. Planner remains used for planning.
  discussionAgentType: process.env.DISCUSSION_AGENT_TYPE || undefined,
  // Issue #90: When set, add this label to the issue when /proceed-to-plan is used (e.g. "ready-for-planning"). Optional.
  proceedToPlanLabel: process.env.PROCEED_TO_PLAN_LABEL || undefined,
  // Plan validation (second model step in planning workflow). Set ENABLE_PLAN_VALIDATION=false or PLAN_VALIDATION_ENABLED=false to disable.
  planValidationEnabled: (process.env.ENABLE_PLAN_VALIDATION ?? process.env.PLAN_VALIDATION_ENABLED) !== 'false',
  // Human validation timeout/skip (Issue #90): wait this long for human approval before applying skip behavior.
  planValidationTimeoutMs: parseInt(process.env.PLAN_VALIDATION_TIMEOUT_MS || '86400000', 10), // default 24h
  // When timeout is reached: 'approve' = treat as approved and allow create-issues; 'reject' = treat as rejected; 'skip-create' = do not run create-issues, post comment.
  planValidationSkipIfTimeout: (process.env.PLAN_VALIDATION_SKIP_IF_TIMEOUT || 'skip-create') as 'approve' | 'reject' | 'skip-create',
  // Create GitHub issues from plan todos when validation is approved. Set ENABLE_CREATE_ISSUES_FROM_PLAN=true to enable.
  enableCreateIssuesFromPlan: process.env.ENABLE_CREATE_ISSUES_FROM_PLAN === 'true',
  // Issue #90: When to create GitHub issues from plan (MCP todos always come from existing createTodosFromPlanActivity).
  // true = always create GH issues when validation approved; false = never (MCP todos only); undefined = auto: true when project has githubProjectNumber.
  createGitHubIssuesFromPlan: process.env.CREATE_GITHUB_ISSUES_FROM_PLAN === 'false' ? false : process.env.CREATE_GITHUB_ISSUES_FROM_PLAN === 'true' ? true : undefined,
  // Model configuration
  // Default to 'auto' if MODEL env var is not set (agent will use its default model)
  model: process.env.MODEL || 'auto',
  modelRouting: {
    triage: process.env.MODEL_TRIAGE || process.env.MODEL || 'auto',
    planning: process.env.MODEL_PLANNING || process.env.MODEL || 'auto',
    coding: process.env.MODEL_CODING || process.env.MODEL || 'auto',
    review: process.env.MODEL_REVIEW || process.env.MODEL || 'auto',
    planValidation: process.env.MODEL_PLAN_VALIDATION || process.env.MODEL_REVIEW || process.env.MODEL || 'auto',
  },
  // Agent runtime routing: which CLI binary to use per stage
  // cursor | opencode | auto  (auto = opencode for triage/planning/coding, cursor for review/planValidation)
  agentRuntime: (process.env.AGENT_RUNTIME || 'auto') as 'cursor' | 'opencode' | 'auto',
  agentRuntimePerStage: {
    triage:         process.env.AGENT_RUNTIME_TRIAGE          || process.env.AGENT_RUNTIME || 'auto',
    planning:       process.env.AGENT_RUNTIME_PLANNING         || process.env.AGENT_RUNTIME || 'auto',
    coding:         process.env.AGENT_RUNTIME_CODING           || process.env.AGENT_RUNTIME || 'auto',
    review:         process.env.AGENT_RUNTIME_REVIEW           || process.env.AGENT_RUNTIME || 'auto',
    planValidation: process.env.AGENT_RUNTIME_PLAN_VALIDATION  || process.env.AGENT_RUNTIME || 'auto',
  },
  // opencode binary path
  opencodeCmd: process.env.OPENCODE_CMD || '/usr/local/bin/opencode',
  // Local LLM server base URL (llama-server / Ollama running Qwen3-Coder-Next)
  // Leave empty to disable; opencode will use MODEL env var for cloud provider
  localModelBaseUrl: process.env.LOCAL_MODEL_BASE_URL || '',
  // Optional: URL for local compressor/summarizer (e.g. Ollama). If set, long context can be summarized before main agent.
  compressorModelUrl: process.env.COMPRESSOR_MODEL_URL || process.env.LOCAL_MODEL_BASE_URL || '',
  // Optional: enable prompt template versioning and logging (template name/version + token count per run).
  promptTemplatesEnabled: process.env.PROMPT_TEMPLATES_ENABLED !== 'false',
  agent: process.env.AGENT,
  
  // Share configuration
  share: process.env.SHARE,
  
  // Learning Loop configuration
  embeddingModel: process.env.EMBEDDING_MODEL || 'BGESmallEN',
  learningPatternThreshold: parseInt(process.env.LEARNING_PATTERN_THRESHOLD || '3', 10),
  learningRuleThreshold: parseInt(process.env.LEARNING_RULE_THRESHOLD || '3', 10),

  // Sandbox builds: run build/test/lint inside Docker containers with the correct language runtime.
  // Opt-in — default false so existing deployments are unaffected.
  enableSandboxBuilds: process.env.ENABLE_SANDBOX_BUILDS === 'true',
  // Verify-fix: when true, use agent to run build/lint/test and fix (general prompt). When false, use static runBuildChecksActivity + runLintActivity.
  verifyViaAgent: process.env.VERIFY_VIA_AGENT === 'true',
  // Optional: Docker network for sandbox containers (default 'none' = no network access)
  sandboxNetwork: process.env.SANDBOX_NETWORK || 'none',

  // Prompt token budgets (config-driven for tuning without deploy)
  promptTokenBudget: {
    default: parseInt(process.env.PROMPT_TOKEN_BUDGET_DEFAULT || '6000', 10),
    planning: parseInt(process.env.PROMPT_TOKEN_BUDGET_PLANNING || '5000', 10),
    coding: parseInt(process.env.PROMPT_TOKEN_BUDGET_CODING || '6000', 10),
    review: parseInt(process.env.PROMPT_TOKEN_BUDGET_REVIEW || '4000', 10),
  },

  // Discuss command: multi-model debate on GitHub Discussions
  discuss: {
    modelPool: (process.env.DISCUSS_MODEL_POOL || '').split(',').map(s => s.trim()).filter(Boolean),
    maxModels: parseInt(process.env.DISCUSS_MAX_MODELS || '3', 10),
    maxReplies: parseInt(process.env.DISCUSS_MAX_REPLIES || '5', 10),
    githubCategory: process.env.DISCUSS_GITHUB_CATEGORY || 'General',
  },
} as const;

/**
 * Get model configuration
 * Note: config.model now has a default value, so this will always return a value
 */
export function getModelConfig() {
  const value = config.model;
  // This check is now redundant since we have a default, but kept for safety
  if (!value) {
    throw new Error('Model configuration is not set (this should not happen with default fallback)');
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
