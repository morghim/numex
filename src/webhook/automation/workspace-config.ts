/**
 * Per-workspace automation config (Issue #88)
 * Missing or malformed config → default to disabled; parse safely.
 */

import { logger } from '../../utils/logger.js';
import { projectService } from '../../services/project.service.js';
import type { WorkspaceAutomationConfig } from './types.js';
import { DEFAULT_WORKSPACE_AUTOMATION_CONFIG } from './types.js';

const CONFIG_KEY_AUTOMATIONS = 'automations' as const;
const AUTOMATION_KEY_ACTION_FAILURE_TO_ISSUE = 'actionFailureToIssue' as const;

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
  return {
    ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG,
    actionFailureToIssue: a[AUTOMATION_KEY_ACTION_FAILURE_TO_ISSUE] === true,
  };
}

/**
 * Get automation config for a workspace. Uses project.config JSON.
 * - If workspace has no project or config is missing → returns defaults (all disabled).
 * - If config is malformed → logs and returns defaults.
 */
export async function getWorkspaceAutomationConfig(
  workspacePath: string | undefined
): Promise<WorkspaceAutomationConfig> {
  if (!workspacePath || typeof workspacePath !== 'string' || !workspacePath.trim()) {
    return { ...DEFAULT_WORKSPACE_AUTOMATION_CONFIG };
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
