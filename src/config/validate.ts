/**
 * Config validation — fail fast on missing / invalid environment variables.
 *
 * Call `validateConfig()` once during server startup (before binding the
 * port) so operators see clear error messages instead of cryptic runtime
 * failures minutes later.
 */

import { config } from './index.js';
import { logger } from '../utils/logger.js';

export interface ConfigValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validate the runtime config and return structured results.
 *
 * - **errors** — config problems that will likely cause crashes.
 * - **warnings** — missing optional values that may limit functionality.
 */
export function validateConfig(): ConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // ── Required for webhook processing ──────────────────────────────────
  if (!config.githubToken) {
    warnings.push(
      'GITHUB_TOKEN/TOKEN env var is not set — GitHub API calls (comments, PRs, reviews) will fail.'
    );
  }

  if (!config.githubWebhookSecret) {
    if (process.env.NODE_ENV === 'test' || config.allowInsecureWebhookVerification) {
      warnings.push(
        'GITHUB_WEBHOOK_SECRET is not set — webhook signature verification is relaxed for this environment.'
      );
    } else {
      errors.push(
        'GITHUB_WEBHOOK_SECRET is required unless ALLOW_INSECURE_WEBHOOKS=true. ' +
        'Refusing to start with unsigned webhook handling enabled.'
      );
    }
  }

  // ── Ports ────────────────────────────────────────────────────────────
  if (Number.isNaN(config.port) || config.port < 1 || config.port > 65535) {
    errors.push(`PORT is invalid (got "${process.env.PORT}"). Must be 1–65535.`);
  }

  if (Number.isNaN(config.apiPort) || config.apiPort < 1 || config.apiPort > 65535) {
    errors.push(`API_PORT is invalid (got "${process.env.API_PORT}"). Must be 1–65535.`);
  }

  // ── Workspace ────────────────────────────────────────────────────────
  if (!config.workspacePath) {
    errors.push('WORKSPACE_PATH is empty — the server will have no workspace to operate on.');
  }

  // ── Agent ────────────────────────────────────────────────────────────
  if (!config.agentCmd) {
    warnings.push(
      'AGENT_CMD is not set — agent spawning will use default path /usr/local/bin/agent.'
    );
  }

  // ── Review token ─────────────────────────────────────────────────────
  if (!config.githubReviewToken && config.githubToken) {
    // Not a problem, just informational.
    // Omit from warnings to keep output clean.
  } else if (!config.githubReviewToken && !config.githubToken) {
    // Already covered by the TOKEN warning above.
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Run validation and log results.  Throws on fatal errors.
 */
export function assertConfigValid(): void {
  const result = validateConfig();

  for (const w of result.warnings) {
    logger.warn(`⚠️  Config: ${w}`);
  }

  if (!result.valid) {
    for (const e of result.errors) {
      logger.error(`❌ Config: ${e}`);
    }
    throw new Error(
      `Configuration is invalid (${result.errors.length} error(s)). Fix the issues above and restart.`
    );
  }

  logger.info('✅ Configuration validated successfully');
}
