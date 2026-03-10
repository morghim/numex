/**
 * Per-workspace automation config (Issue #88)
 * Missing or malformed config → default to disabled; parse safely.
 * File-first: .opencode/project.json overrides DB for automations and verify.
 */

import * as path from 'path';
import { promises as fs } from 'fs';
import { logger } from '../../utils/logger.js';
import { projectService } from '../../services/project.service.js';
import type { WorkspaceAutomationConfig, VerifyConfig } from './types.js';
import { DEFAULT_WORKSPACE_AUTOMATION_CONFIG } from './types.js';

const CONFIG_KEY_AUTOMATIONS = 'automations' as const;
const AUTOMATION_KEY_ACTION_FAILURE_TO_ISSUE = 'actionFailureToIssue' as const;
const AUTOMATION_KEY_AUTO_REVIEW_ON_PR = 'autoReviewOnPR' as const;
const AUTOMATION_KEY_AUTO_RE_REVIEW_ON_PUSH = 'autoReReviewOnPush' as const;
const AUTOMATION_KEY_REVIEW_COOLDOWN_MS = 'reviewCooldownMs' as const;
const AUTOMATION_KEY_AUTO_FIX_ON_REVIEW_CHANGES = 'autoFixOnReviewChanges' as const;
const AUTOMATION_KEY_AUTO_MERGE_ON_APPROVAL = 'autoMergeOnApproval' as const;
const AUTOMATION_KEY_PRE_REVIEW_TOOLS = 'preReviewTools' as const;
const AUTOMATION_KEY_SECURITY_SCAN_ON_PR = 'securityScanOnPR' as const;
const AUTOMATION_KEY_DEPENDENCY_AUDIT_ON_PR = 'dependencyAuditOnPR' as const;
const AUTOMATION_KEY_SECRETS_SCAN_ON_PUSH = 'secretsScanOnPush' as const;
const AUTOMATION_KEY_CONTAINER_SCAN_ON_BUILD = 'containerScanOnBuild' as const;
const AUTOMATION_KEY_AUTO_REMEDIATE_SECURITY = 'autoRemediateSecurity' as const;
const AUTOMATION_KEY_VERIFY_VIA_AGENT = 'verifyViaAgent' as const;
const AUTOMATION_KEY_AUTO_PLAN_ON_ISSUE_OPEN = 'autoPlanOnIssueOpen' as const;
const AUTOMATION_KEY_AUTO_PLAN_ON_LABEL = 'autoPlanOnLabel' as const;
const AUTOMATION_KEY_AUTO_REVIEW_ON_READY_FOR_REVIEW = 'autoReviewOnReadyForReview' as const;
const AUTOMATION_KEY_AUTO_FIX_ON_CI_FAILURE = 'autoFixOnCIFailure' as const;
const AUTOMATION_KEY_AUTO_DISCOVER_FROM_DISCUSSION = 'autoDiscoverFromDiscussion' as const;
const CONFIG_KEY_VERIFY = 'verify' as const;

const DEFAULT_REVIEW_COOLDOWN_MS = 300_000;
const VALID_REMEDIATE: Array<'issue' | 'pr_comment' | 'block'> = ['issue', 'pr_comment', 'block'];

function parsePreReviewTools(v: unknown): WorkspaceAutomationConfig['preReviewTools'] {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  return {
    eslint: o['eslint'] === true,
    semgrep: o['semgrep'] === true,
  };
}

/**
 * Parses parsed project config (object) into WorkspaceAutomationConfig.
 * Invalid or missing data returns defaults (all disabled). Never throws.
 */
export function parseAutomationConfigFromObject(parsed: unknown): WorkspaceAutomationConfig {
  if (parsed === null || typeof parsed !== 'object') {
    return { ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG };
  }

  const obj = parsed as Record<string, unknown>;
  const automations = obj[CONFIG_KEY_AUTOMATIONS];
  if (automations === null || typeof automations !== 'object' || Array.isArray(automations)) {
    return { ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG };
  }

  const a = automations as Record<string, unknown>;
  const reviewCooldownRaw = a[AUTOMATION_KEY_REVIEW_COOLDOWN_MS];
  const reviewCooldownMs =
    typeof reviewCooldownRaw === 'number' && reviewCooldownRaw >= 0
      ? reviewCooldownRaw
      : DEFAULT_REVIEW_COOLDOWN_MS;

  const remediateRaw = a[AUTOMATION_KEY_AUTO_REMEDIATE_SECURITY];
  const autoRemediateSecurity =
    typeof remediateRaw === 'string' && VALID_REMEDIATE.includes(remediateRaw as 'issue' | 'pr_comment' | 'block')
      ? (remediateRaw as WorkspaceAutomationConfig['autoRemediateSecurity'])
      : undefined;

  const autoPlanOnLabelRaw = a[AUTOMATION_KEY_AUTO_PLAN_ON_LABEL];
  const autoPlanOnLabel = Array.isArray(autoPlanOnLabelRaw)
    ? (autoPlanOnLabelRaw as unknown[]).filter((x): x is string => typeof x === 'string').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : undefined;

  return {
    ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG,
    actionFailureToIssue: a[AUTOMATION_KEY_ACTION_FAILURE_TO_ISSUE] === true,
    autoReviewOnPR: a[AUTOMATION_KEY_AUTO_REVIEW_ON_PR] === true,
    autoReReviewOnPush: a[AUTOMATION_KEY_AUTO_RE_REVIEW_ON_PUSH] === true,
    reviewCooldownMs,
    autoFixOnReviewChanges: a[AUTOMATION_KEY_AUTO_FIX_ON_REVIEW_CHANGES] === true,
    autoMergeOnApproval: a[AUTOMATION_KEY_AUTO_MERGE_ON_APPROVAL] === true,
    preReviewTools: parsePreReviewTools(a[AUTOMATION_KEY_PRE_REVIEW_TOOLS]),
    securityScanOnPR: a[AUTOMATION_KEY_SECURITY_SCAN_ON_PR] === true,
    dependencyAuditOnPR: a[AUTOMATION_KEY_DEPENDENCY_AUDIT_ON_PR] === true,
    secretsScanOnPush: a[AUTOMATION_KEY_SECRETS_SCAN_ON_PUSH] === true,
    containerScanOnBuild: a[AUTOMATION_KEY_CONTAINER_SCAN_ON_BUILD] === true,
    autoRemediateSecurity,
    verifyViaAgent: a[AUTOMATION_KEY_VERIFY_VIA_AGENT] === true,
    autoPlanOnIssueOpen: a[AUTOMATION_KEY_AUTO_PLAN_ON_ISSUE_OPEN] === true,
    autoPlanOnLabel: autoPlanOnLabel?.length ? autoPlanOnLabel : undefined,
    autoReviewOnReadyForReview: a[AUTOMATION_KEY_AUTO_REVIEW_ON_READY_FOR_REVIEW] === true,
    autoFixOnCIFailure: a[AUTOMATION_KEY_AUTO_FIX_ON_CI_FAILURE] === true,
    autoDiscoverFromDiscussion: a[AUTOMATION_KEY_AUTO_DISCOVER_FROM_DISCUSSION] === true,
  };
}

function parseVerifyConfig(v: unknown): VerifyConfig | undefined {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const script = typeof o['script'] === 'string' ? o['script'].trim() : undefined;
  const agentPrompt = o['agentPrompt'] === null ? null : typeof o['agentPrompt'] === 'string' ? o['agentPrompt'].trim() || null : undefined;
  if (script === undefined && agentPrompt === undefined) return undefined;
  return { script: script || undefined, agentPrompt: agentPrompt ?? undefined };
}

/**
 * Read workspace config from .opencode/project.json if present.
 * Returns { automations?, verify?, webhookSecret? } or null if file missing/invalid.
 */
export async function readWorkspaceConfigFile(
  workspacePath: string
): Promise<{ automations?: unknown; verify?: VerifyConfig; webhookSecret?: string } | null> {
  const filePath = path.join(path.resolve(workspacePath), '.opencode', 'project.json');
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const data = JSON.parse(raw) as Record<string, unknown>;
    const automations = data['automations'];
    const verifyRaw = data[CONFIG_KEY_VERIFY];
    const verify = parseVerifyConfig(verifyRaw);
    const githubConfig = data['github'];
    const webhookConfig = data['webhook'];
    const webhookSecret =
      typeof data['webhookSecret'] === 'string'
        ? data['webhookSecret'].trim() || undefined
        : githubConfig && typeof githubConfig === 'object' && typeof (githubConfig as Record<string, unknown>)['webhookSecret'] === 'string'
          ? (((githubConfig as Record<string, unknown>)['webhookSecret'] as string).trim() || undefined)
          : webhookConfig && typeof webhookConfig === 'object' && typeof (webhookConfig as Record<string, unknown>)['secret'] === 'string'
            ? (((webhookConfig as Record<string, unknown>)['secret'] as string).trim() || undefined)
            : undefined;
    return { automations: automations ?? undefined, verify, webhookSecret };
  } catch {
    return null;
  }
}

/**
 * Get verify config for a workspace. File-first: .opencode/project.json then DB project.config.
 */
export async function getWorkspaceVerifyConfig(
  workspacePath: string | undefined
): Promise<VerifyConfig | undefined> {
  if (!workspacePath || typeof workspacePath !== 'string' || !workspacePath.trim()) {
    return undefined;
  }

  const fileConfig = await readWorkspaceConfigFile(workspacePath);
  if (fileConfig?.verify !== undefined) {
    return fileConfig.verify;
  }

  try {
    const projectData = await projectService.getProjectByWorkspace(workspacePath);
    const raw = projectData?.project?.config;
    if (typeof raw !== 'string') return undefined;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parseVerifyConfig(parsed[CONFIG_KEY_VERIFY]);
  } catch {
    return undefined;
  }
}

/**
 * Get webhook secret for a workspace. File-first: .opencode/project.json then DB project.config JSON.
 */
export async function getWorkspaceWebhookSecret(
  workspacePath: string | undefined
): Promise<string | undefined> {
  if (!workspacePath || typeof workspacePath !== 'string' || !workspacePath.trim()) {
    return undefined;
  }

  const fileConfig = await readWorkspaceConfigFile(workspacePath);
  if (fileConfig?.webhookSecret) {
    return fileConfig.webhookSecret;
  }

  try {
    const projectData = await projectService.getProjectByWorkspace(workspacePath);
    const raw = projectData?.project?.config;
    if (typeof raw !== 'string') return undefined;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const direct = parsed['webhookSecret'];
    if (typeof direct === 'string' && direct.trim()) {
      return direct.trim();
    }
    const githubConfig = parsed['github'];
    if (githubConfig && typeof githubConfig === 'object') {
      const candidate = (githubConfig as Record<string, unknown>)['webhookSecret'];
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
    const webhookConfig = parsed['webhook'];
    if (webhookConfig && typeof webhookConfig === 'object') {
      const candidate = (webhookConfig as Record<string, unknown>)['secret'];
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Get automation config for a workspace. File-first: .opencode/project.json then project.config JSON.
 * - If workspace has no project or config is missing → returns defaults (all disabled).
 * - If config is malformed → logs and returns defaults.
 */
export async function getWorkspaceAutomationConfig(
  workspacePath: string | undefined
): Promise<WorkspaceAutomationConfig> {
  if (!workspacePath || typeof workspacePath !== 'string' || !workspacePath.trim()) {
    return { ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG };
  }

  const fileConfig = await readWorkspaceConfigFile(workspacePath);
  if (fileConfig?.automations !== undefined) {
    return parseAutomationConfigFromObject({ [CONFIG_KEY_AUTOMATIONS]: fileConfig.automations });
  }

  try {
    const projectData = await projectService.getProjectByWorkspace(workspacePath);
    if (!projectData?.project?.config) {
      return { ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG };
    }

    const raw = projectData.project.config;
    if (typeof raw !== 'string') {
      return { ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      logger.warn('Workspace automation config: invalid JSON, using defaults', {
        workspacePath,
      });
      return { ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG };
    }
    return parseAutomationConfigFromObject(parsed);
  } catch (err) {
    logger.warn('Workspace automation config: error resolving project, using defaults', {
      workspacePath,
      error: err instanceof Error ? err.message : String(err),
    });
    return { ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG };
  }
}
