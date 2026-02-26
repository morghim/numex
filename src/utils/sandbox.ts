/**
 * Sandbox execution utility.
 * Runs commands inside ephemeral Docker containers with the workspace mounted.
 * Falls back to host execution when sandbox is disabled or no image is specified.
 */

import { execCommand, escapeShell } from './shell.js';
import { config } from '../config/index.js';
import { logger } from './logger.js';

export interface SandboxOptions {
  image: string;
  workspacePath: string;
  command: string;
  timeoutMs?: number;
  env?: Record<string, string>;
  /** Docker network mode. Defaults to config.sandboxNetwork ('none' = no network). */
  network?: string;
  /** Allow network access (overrides network to 'bridge'). Useful for install commands. */
  allowNetwork?: boolean;
}

export interface SandboxOverride {
  image: string;
  env?: Record<string, string>;
}

/**
 * Read optional `.opencode/sandbox.json` override from the workspace.
 * Returns null if the file doesn't exist or is invalid.
 */
export async function readSandboxOverride(workspacePath: string): Promise<SandboxOverride | null> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');
  try {
    const raw = await fs.readFile(join(workspacePath, '.opencode', 'sandbox.json'), 'utf-8');
    const data = JSON.parse(raw);
    if (data && typeof data.image === 'string') {
      return {
        image: data.image,
        env: data.env && typeof data.env === 'object' ? data.env : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Execute a command inside a Docker container with the workspace mounted at /app.
 *
 * Security defaults:
 *  - `--rm` (auto-remove container)
 *  - `--network none` (no network access, configurable)
 *  - `--user` matches host UID/GID for correct file ownership
 */
export async function execInSandbox(options: SandboxOptions): Promise<{ stdout: string; stderr: string }> {
  const {
    image,
    workspacePath,
    command,
    timeoutMs,
    env,
    allowNetwork,
  } = options;
  const network = allowNetwork ? 'bridge' : (options.network ?? config.sandboxNetwork ?? 'none');

  const dockerArgs: string[] = [
    'docker', 'run', '--rm',
    '-v', `${workspacePath}:/app`,
    '-w', '/app',
    '--network', network,
  ];

  // Match host UID/GID so files written by the container have correct ownership
  try {
    const { stdout: uidOut } = await execCommand('id -u');
    const { stdout: gidOut } = await execCommand('id -g');
    const uid = uidOut.trim();
    const gid = gidOut.trim();
    if (uid && gid) {
      dockerArgs.push('--user', `${uid}:${gid}`);
    }
  } catch {
    // Non-fatal: skip --user if id command fails
  }

  if (env) {
    for (const [key, value] of Object.entries(env)) {
      dockerArgs.push('-e', `${key}=${value}`);
    }
  }

  dockerArgs.push(image, 'sh', '-c', command);

  const dockerCmd = dockerArgs
    .map((arg, i) => {
      // Quote arguments that contain spaces or special chars (skip first two: 'docker' 'run')
      if (i < 2) return arg;
      if (/[\s"'$`\\|&;(){}]/.test(arg)) return escapeShell(arg);
      return arg;
    })
    .join(' ');

  logger.info(`[Sandbox] Running in ${image}: ${command}`);
  logger.debug(`[Sandbox] Full command: ${dockerCmd}`);

  return execCommand(dockerCmd, { timeoutMs });
}

/**
 * Execute a command on the host or inside a sandbox depending on configuration.
 *
 * Decision logic:
 *  1. If `config.enableSandboxBuilds` is false → host
 *  2. If `dockerImage` is null → host
 *  3. Check for `.opencode/sandbox.json` override → use override image if present
 *  4. Otherwise → sandbox with the given image
 */
export async function execMaybeInSandbox(
  command: string,
  workspacePath: string,
  dockerImage: string | null,
  opts?: { timeoutMs?: number; env?: Record<string, string>; allowNetwork?: boolean }
): Promise<{ stdout: string; stderr: string }> {
  if (!config.enableSandboxBuilds || !dockerImage) {
    const reason = !config.enableSandboxBuilds
      ? 'sandbox disabled (ENABLE_SANDBOX_BUILDS not true)'
      : 'no docker image provided';
    logger.info(`[Sandbox] Running on host (${reason}): ${command}`);
    return execCommand(command, { cwd: workspacePath, timeoutMs: opts?.timeoutMs });
  }

  // Check for project-level override
  const override = await readSandboxOverride(workspacePath);
  const image = override?.image ?? dockerImage;
  const mergedEnv = { ...(opts?.env ?? {}), ...(override?.env ?? {}) };

  logger.info(`[Sandbox] Using sandbox (image: ${image}): ${command}`);
  return execInSandbox({
    image,
    workspacePath,
    command,
    timeoutMs: opts?.timeoutMs,
    env: Object.keys(mergedEnv).length > 0 ? mergedEnv : undefined,
    allowNetwork: opts?.allowNetwork,
  });
}
