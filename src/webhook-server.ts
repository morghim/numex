/**
 * Webhook Server (Backward Compatibility Shim)
 *
 * This file re-exports webhook handler functions from the new modular structure
 * at src/webhook/. All consumers (webhook.routes.ts, workspace-webhook.routes.ts, tests)
 * continue to import from this path without changes.
 *
 * @deprecated Import from './webhook/index.js' directly for new code.
 */

export {
  startAgentWorkflowForIssue,
  handleIssueComment,
  handlePullRequest,
  handlePRReview,
  handleMentionCommandFromIssueComment,
} from './webhook/index.js';
