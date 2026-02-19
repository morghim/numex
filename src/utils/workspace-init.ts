/**
 * Workspace initialization utilities
 * Handles parsing and running workspace init commands from project config
 */

import { logger } from '../utils/logger.js';
import { projectService } from '../services/project.service.js';
import { execCommandNoShell } from './shell.js';

const CONFIG_KEY_WORKSPACE_INIT_COMMANDS = 'workspaceInitCommands';
const DEFAULT_WORKSPACE_INIT_TIMEOUT_MS = 10 * 60 * 1000;
const DISALLOWED_SHELL_PATTERNS = [/\|\|/, /&&/, /[<>;]/, /`/, /\$\(/];

type ParsedCommand = { command: string; args: string[] };

async function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timeout: NodeJS.Timeout | undefined;
  const timer = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timer]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

function hasShellOperators(command: string): boolean {
  return DISALLOWED_SHELL_PATTERNS.some(pattern => pattern.test(command));
}

function parseCommandLine(commandLine: string): ParsedCommand | null {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < commandLine.length; i += 1) {
    const char = commandLine[i];
    const nextChar = i + 1 < commandLine.length ? commandLine[i + 1] : '';

    if (quote === '"') {
      if (char === '"') {
        quote = null;
        continue;
      }

      if (char === '\\' && (nextChar === '"' || nextChar === '\\')) {
        current += nextChar;
        i += 1;
        continue;
      }

      current += char;
      continue;
    }

    if (quote === "'") {
      if (char === "'") {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }

    if (char === '\\') {
      if (nextChar && nextChar.trim() === '') {
        current += nextChar;
        i += 1;
        continue;
      }

      if (nextChar === '"' || nextChar === "'" || nextChar === '\\') {
        current += nextChar;
        i += 1;
        continue;
      }

      current += char;
      continue;
    }

    if (char.trim() === '') {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }

    current += char;
  }

  if (quote) {
    return null;
  }

  if (current.length > 0) {
    tokens.push(current);
  }

  if (tokens.length === 0) {
    return null;
  }

  return { command: tokens[0], args: tokens.slice(1) };
}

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

  let hadInvalidCommand = false;

  for (const [index, command] of sanitizedCommands.entries()) {
    try {
      if (hasShellOperators(command)) {
        hadInvalidCommand = true;
        logger.warn('Skipping workspace init command with shell operators', {
          command,
        });
        continue;
      }

      const parsed = parseCommandLine(command);
      if (!parsed) {
        hadInvalidCommand = true;
        logger.warn('Skipping workspace init command with invalid quoting', {
          command,
        });
        continue;
      }

      logger.info(
        `Running workspace init command ${index + 1}/${sanitizedCommands.length}: ${command}`,
        {
          cwd: workspacePath,
          timeoutMs,
        }
      );
      await runWithTimeout(
        execCommandNoShell(parsed.command, parsed.args, { cwd: workspacePath, timeoutMs }),
        timeoutMs,
        `Workspace init command ${index + 1}/${sanitizedCommands.length}`
      );
      logger.info(`✅ Workspace init command succeeded: ${command}`);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      if (errorMessage.includes('timed out after')) {
        logger.error(`⏱️ Workspace init command timed out: ${command}`, { timeoutMs });
      } else {
        logger.error(`❌ Workspace init command failed: ${command}`, { error: errorMessage });
      }
      return false;
    }
  }

  if (hadInvalidCommand) {
    logger.warn('One or more workspace init commands were skipped due to invalid syntax');
    return false;
  }

  logger.info(`✅ All ${sanitizedCommands.length} workspace init commands completed successfully`);
  return true;
}
