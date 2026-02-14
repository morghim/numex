/**
 * Command Registry (Issue #83)
 *
 * Plugin contract: register commands by name with a handler and optional metadata.
 * The mention handler dispatches via the registry so built-in and plugin commands
 * get the same pipeline (idempotency, comment replies, tracking).
 */

import type { CmdContext } from './handlers/commands/types.js';

export interface CommandMeta {
  description?: string;
  worksOn?: string;
}

export interface CommandEntry {
  name: string;
  handler: (ctx: CmdContext) => Promise<void>;
  meta?: CommandMeta;
}

const registry = new Map<string, CommandEntry>();

/**
 * Register a command. Plugins and built-in handlers use this.
 * Overwrites existing registration for the same name.
 */
export function registerCommand(name: string, handler: (ctx: CmdContext) => Promise<void>, meta?: CommandMeta): void {
  registry.set(name, { name, handler, meta });
}

/**
 * Get a command entry by name (e.g. "/plan", "/review").
 */
export function getCommand(name: string): CommandEntry | undefined {
  return registry.get(name);
}

/**
 * List all registered commands for help and parsing.
 */
export function listCommands(): CommandEntry[] {
  return Array.from(registry.values());
}

/**
 * Check if a command is registered.
 */
export function hasCommand(name: string): boolean {
  return registry.has(name);
}
