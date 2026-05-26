/**
 * Webhook Module
 * Central entry point for all webhook-related code.
 */

// Handlers
export {
  startAgentWorkflowForIssue,
  handleIssueOpened,
  handleIssueComment,
  handlePullRequest,
  handlePRReview,
  handleMentionCommandFromIssueComment,
} from './handlers/index.js';

// Types
export type {
  ParsedCommand,
  MentionCommand,
  MentionCommandPayload,
  CommandTargetType,
  GitHubWebhookPayload,
  GitHubUser,
  GitHubIssue,
  GitHubComment,
  GitHubPullRequest,
  GitHubReview,
} from './webhook.types.js';

// Utilities
export {
  parseMentionCommand,
  stripMentionAndCommand,
  truncateForGitHub,
  runWithTimeout,
  isBotUser,
  collectRightSideLinesFromPatch,
  formatCommentWithCodeSnippets,
  formatAlreadyProcessed,
  formatProcessing,
  formatStatus,
} from './utils/webhook.helpers.js';
