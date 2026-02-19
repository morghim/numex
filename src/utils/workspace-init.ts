/**
 * Workspace initialization utilities
 * Handles parsing and running workspace init commands from project config
 */

import { logger } from '../utils/logger.js';
import { projectService } from '../services/project.service.js';
import { execCommand } from './shell.js';

const CONFIG_KEY_WORKSPACE_INIT_COMMANDS = 'workspaceInitCommands';
const DEFAULT_WORKSPACE_INIT_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Parses workspace init commands from project config object.
 * Filters out non-string items and trims whitespace.
 * Returns empty array for invalid or missing data.
 */
export function parseWorkspaceInitCommandsFromObject(parsed: unknown): string[] {
  if (parsed === null || typeof parsed !== 'object') {
    return [];
  }

  const commandsConfig = (parsed as Record<string, unknown>)[CONFIG_KEY_WORKSPACE_INIT_COMMANDS];
  
  if (!Array.isArray(commandsConfig)) {
    return [];
  }

  return commandsConfig
    .filter((cmd): cmd is string => 
      typeof cmd === 'string' && cmd.trim().length > 0
    )
    .map(cmd => cmd.trim());
}

/**
 * Get workspace init commands for a workspace.
 * Uses project.config JSON.
 * - If workspace has no project or config is missing → returns empty array.
 * - If config is malformed → logs and returns empty array.
 */
export async function getWorkspaceInitCommands(
  workspacePath: string | undefined
): Promise<string[]> {
  if (!workspacePath || typeof workspacePath !== 'string' || !workspacePath.trim()) {
    logger.warn('getWorkspaceInitCommands: invalid workspace path');
    return [];
  }

  try {
    const projectData = await projectService.getProjectByWorkspace(workspacePath);
    if (!projectData?.project?.config) {
      return [];
    }

    const raw = projectData.project.config;
    if (typeof raw !== 'string') {
      return [];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      logger.warn('WorkspaceInitCommands: invalid JSON', {
        workspacePath,
        error: err instanceof Error ? err.message : String(err),
      });
      return [];
    }
    return parseWorkspaceInitCommandsFromObject(parsed);
  } catch (err) {
    logger.warn('WorkspaceInitCommands: error resolving project', {
      workspacePath,
      error: err instanceof Error ? err.message : String(err),
    });
    return [];
  }
}

/**
 * Run workspace init commands in the given workspace path.
 * Returns true if all commands succeeded, false if any failed.
 * Logs errors but does not throw.
 */
export async function runWorkspaceInitCommands(
  workspacePath: string,
  commands: string[],
  options?: { timeoutMs?: number }
): Promise<boolean> {
  if (!Array.isArray(commands) || commands.length === 0) {
    logger.info('No workspace init commands to run');
    return true;
  }

  const sanitizedCommands = commands
    .filter((command): command is string => typeof command === 'string' && command.trim().length > 0)
    .map(command => command.trim());

  if (sanitizedCommands.length === 0) {
    logger.info('No workspace init commands to run');
    return true;
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_WORKSPACE_INIT_TIMEOUT_MS;
  logger.info(`Running ${sanitizedCommands.length} workspace init commands`, {
    commands: sanitizedCommands,
    timeoutMs,
  });

  for (const [index, command] of sanitizedCommands.entries()) {
    try {
      logger.info(
        `Running workspace init command ${index + 1}/${sanitizedCommands.length}: ${command}`,
        {
          cwd: workspacePath,
          timeoutMs,
        }
      );
      await execCommand(command, { cwd: workspacePath, timeoutMs });
      logger.info(`✅ Workspace init command succeeded: ${command}`);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      logger.error(`❌ Workspace init command failed: ${command}`, { error: errorMessage });
      return false;
    }
  }

  logger.info(`✅ All ${sanitizedCommands.length} workspace init commands completed successfully`);
  return true;
}
