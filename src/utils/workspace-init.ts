/**
 * Workspace initialization utilities
 * Handles running workspace init commands
 */

import { logger } from '../utils/logger.js';
import { execCommandNoShell } from './shell.js';

const DEFAULT_WORKSPACE_INIT_TIMEOUT_MS = 10 * 60 * 1000;
const DISALLOWED_SHELL_PATTERNS = [/\|\|/, /&&/, /[<>;]/, /`/, /\$\(/];

type ParsedCommand = { command: string; args: string[] };

/**
 * Parse optional command arrays.
 * - Non-array input returns an empty array.
 * - Non-string or whitespace-only items are skipped.
 */
export function parseOptionalCommandArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((command): command is string => typeof command === 'string')
    .map(command => command.trim())
    .filter(command => command.length > 0);
}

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
 * Run workspace init commands in the given workspace path.
 * Returns true if all commands succeeded, false if any failed.
 * Logs errors but does not throw.
 */
export async function runWorkspaceInitCommands(
  workspacePath: string,
  commands?: unknown,
  options?: { timeoutMs?: number }
): Promise<boolean> {
  const sanitizedCommands = parseOptionalCommandArray(commands);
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
