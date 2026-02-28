/**
 * Workspace CLI Commands
 * Commands for managing agent workspaces
 */

import * as path from 'path';
import { promises as fs } from 'fs';
import { Command } from 'commander';
import { agentWorkspaceService } from '../../services/agent-workspace.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { agentService } from '../../services/agent.service.js';
import { taskService } from '../../services/task.service.js';
import { execCommand } from '../../utils/shell.js';

const PROJECT_CONFIG_FILENAME = '.opencode/project.json';

/** Default timeout for running verify script from CLI (5 min). */
const DEFAULT_VERIFY_RUN_TIMEOUT_MS = 5 * 60 * 1000;

async function readProjectConfig(workspacePath: string): Promise<Record<string, unknown>> {
  const filePath = path.join(path.resolve(workspacePath), PROJECT_CONFIG_FILENAME);
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function writeProjectConfig(workspacePath: string, data: Record<string, unknown>): Promise<void> {
  const dir = path.join(path.resolve(workspacePath), '.opencode');
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, 'project.json');
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

async function detectVerifyScript(workspacePath: string): Promise<string | null> {
  const resolved = path.resolve(workspacePath);
  const candidates = [
    path.join(resolved, 'package.json'),
    path.join(resolved, 'apps', 'package.json'),
  ];
  for (const p of candidates) {
    try {
      const raw = await fs.readFile(p, 'utf-8');
      const pkg = JSON.parse(raw) as { scripts?: Record<string, string> };
      const scripts = pkg?.scripts;
      if (!scripts || typeof scripts !== 'object') continue;
      const relDir = path.relative(resolved, path.dirname(p)) || '.';
      const prefix = relDir === '.' ? '' : `cd ${relDir} && `;
      if (scripts['ci']) return (prefix + 'pnpm run ci').trim() || 'npm run ci';
      if (scripts['verify']) return (prefix + 'pnpm run verify').trim() || 'npm run verify';
      if (scripts['test'] && scripts['build'])
        return (prefix + 'pnpm run build && pnpm run test').trim() || 'npm run build && npm run test';
      if (scripts['build']) return (prefix + 'pnpm run build').trim() || 'npm run build';
    } catch {
      // skip
    }
  }
  return null;
}

/**
 * Run the verify script or command in the workspace (same logic as runVerifyScriptActivity).
 * One-off for CLI; does not use Temporal. Returns { ok, stdout, stderr }.
 */
async function runVerifyScriptLocal(
  workspacePath: string,
  script: string,
  timeoutMs: number
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  const resolved = path.resolve(workspacePath);
  const isPathLike =
    script.startsWith('./') ||
    script.startsWith('/') ||
    (!script.includes(' ') && script.includes('/'));
  const cmd = isPathLike ? `sh "${path.resolve(resolved, script)}"` : script;
  try {
    const res = await execCommand(cmd, { cwd: resolved, timeoutMs });
    return { ok: true, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
  } catch (e: unknown) {
    const err = e as Error & { stdout?: string; stderr?: string };
    const stdout = typeof err?.stdout === 'string' ? err.stdout : '';
    const stderr =
      typeof err?.stderr === 'string' ? err.stderr : (e instanceof Error ? e.message : String(e));
    return { ok: false, stdout, stderr };
  }
}

/**
 * Run agent once to suggest verify config. Returns parsed { script?, agentPrompt? } or null.
 * One session per call.
 */
async function runAgentSuggestVerifyConfig(
  workspacePath: string,
  timeoutMs: number
): Promise<{ script?: string; agentPrompt?: string | null } | null> {
  const { agentRuntimeRouter } = await import('../../services/agent-runtime-router.service.js');
  const prompt = [
    'You are helping configure how to verify this project (build/test/lint).',
    'Analyze the workspace and determine the best verify script or command (e.g. from package.json scripts like ci, verify, test, build; or scripts/; or Makefile).',
    'Reply with ONLY a single JSON object, no other text or markdown. Example:',
    '{"script": "./scripts/verify.sh"} or {"script": "pnpm run ci", "agentPrompt": "Run pnpm run ci; reply VERIFY_SUCCESS or VERIFY_FAILED."}',
    'Use "script" for the command or path to run. Use "agentPrompt" only if you want a custom prompt when using agent-based verify. If no agent prompt needed, omit it.',
  ].join('\n');

  const response = await agentRuntimeRouter.spawnAgentAndCollectResponse(prompt, workspacePath, {
    timeout: timeoutMs,
    stage: 'coding',
  });
  const text = typeof response === 'string' ? response : response?.text ?? '';
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  try {
    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    const script =
      typeof parsed.script === 'string' && parsed.script.trim() ? parsed.script.trim() : undefined;
    const agentPrompt =
      parsed.agentPrompt === undefined
        ? undefined
        : typeof parsed.agentPrompt === 'string'
          ? parsed.agentPrompt.trim() || null
          : null;
    return { script, agentPrompt };
  } catch {
    return null;
  }
}

/**
 * Run agent once to fix verify failures. One session per call.
 */
async function runAgentFixVerifyErrors(
  workspacePath: string,
  stdout: string,
  stderr: string,
  script: string,
  timeoutMs: number
): Promise<void> {
  const { agentRuntimeRouter } = await import('../../services/agent-runtime-router.service.js');
  const prompt = [
    'The verify command failed. Your job: fix the project so that the verify command succeeds.',
    `Verify command: ${script}`,
    '',
    'Output from the failed run:',
    '--- stdout ---',
    stdout.slice(-4000),
    '--- stderr ---',
    stderr.slice(-4000),
    '',
    'Make the necessary code or config changes in this workspace, then reply with DONE.',
  ].join('\n');

  await agentRuntimeRouter.spawnAgentAndCollectResponse(prompt, workspacePath, {
    timeout: timeoutMs,
    stage: 'coding',
  });
}

export function registerWorkspaceCommands(program: Command) {
  const workspaceCmd = program
    .command('workspace')
    .description('Manage agent workspaces')
    .alias('ws');

  // List workspaces
  workspaceCmd
    .command('list')
    .description('List all agent workspaces')
    .option('--workspace <path>', 'Project workspace path')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const workspaces = await agentWorkspaceService.listAgentWorkspaces(workspacePath);

        if (options.json) {
          console.log(JSON.stringify(workspaces, null, 2));
          return;
        }

        formatSection('Agent Workspaces');
        if (workspaces.length === 0) {
          formatInfo('No agent workspaces found');
          return;
        }

        const tableData = await Promise.all(
          workspaces.map(async (wsPath) => {
            const info = await agentWorkspaceService.getWorkspaceInfo(wsPath);
            const name = wsPath.split('/').pop() || wsPath;
            return {
              Name: name.substring(0, 50) + (name.length > 50 ? '...' : ''),
              Path: wsPath.substring(0, 60) + (wsPath.length > 60 ? '...' : ''),
              Files: info.fileCount.toString(),
              Size: `${(info.size / 1024 / 1024).toFixed(2)} MB`,
            };
          })
        );

        formatTable(tableData, ['Name', 'Path', 'Files', 'Size']);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Show workspace info
  workspaceCmd
    .command('info')
    .description('Show workspace information')
    .argument('<workspace-path>', 'Workspace path')
    .action(async (workspacePath) => {
      try {
        const info = await agentWorkspaceService.getWorkspaceInfo(workspacePath);

        formatSection('Workspace Information');
        console.log(`Path: ${workspacePath}`);
        console.log(`Exists: ${info.exists ? 'Yes' : 'No'}`);
        if (info.exists) {
          console.log(`Files: ${info.fileCount}`);
          console.log(`Size: ${(info.size / 1024 / 1024).toFixed(2)} MB`);
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Create workspace for agent and task
  workspaceCmd
    .command('create')
    .description('Create agent workspace for task')
    .argument('<agent-id>', 'Agent ID')
    .argument('<task-id>', 'Task ID')
    .option('--workspace <path>', 'Project workspace path')
    .action(async (agentId, taskId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get agent and task
        const agent = await agentService.getAgent(workspacePath, agentId);
        if (!agent) {
          formatError('Agent not found');
          process.exit(1);
        }

        const task = await taskService.getTask(workspacePath, taskId);
        if (!task) {
          formatError('Task not found');
          process.exit(1);
        }

        formatInfo(`Creating workspace for ${agent.name} working on task: ${task.title}`);

        const agentWorkspacePath = await agentWorkspaceService.createAgentWorkspace(
          workspacePath,
          agent.id,
          agent.type,
          task.id,
          task.sessionId || undefined
        );

        formatSuccess(`Agent workspace created: ${agentWorkspacePath}`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Cleanup workspace
  workspaceCmd
    .command('cleanup')
    .description('Cleanup agent workspace')
    .argument('<workspace-path>', 'Workspace path')
    .option('--force', 'Force cleanup')
    .action(async (workspacePath, options) => {
      try {
        if (!options.force) {
          const { confirm } = await import('inquirer').then((m) =>
            m.default.prompt([
              {
                type: 'confirm',
                name: 'confirm',
                message: `Are you sure you want to cleanup workspace: ${workspacePath}?`,
                default: false,
              },
            ])
          );

          if (!confirm) {
            formatInfo('Cancelled');
            return;
          }
        }

        await agentWorkspaceService.cleanupAgentWorkspace(workspacePath);
        formatSuccess(`Workspace cleaned up: ${workspacePath}`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Init workspace verify config (.opencode/project.json)
  workspaceCmd
    .command('verify-init')
    .description(
      'Initialize or update workspace verify config (script and/or agent prompt) in .opencode/project.json'
    )
    .option('--workspace <path>', 'Project workspace path')
    .option(
      '--script <path-or-command>',
      'Verify script path or command (e.g. ./scripts/verify.sh or pnpm run ci)'
    )
    .option(
      '--agent-prompt <text>',
      'Custom prompt for agent when no script is set (fallback verify)'
    )
    .option('--detect', 'Detect verify script from package.json (root or apps/) and write to config')
    .option(
      '--agent',
      'Use agent to analyze workspace and suggest verify.script + verify.agentPrompt (one session)'
    )
    .option(
      '--run',
      'Run the verify command; on failure ask to start agent to fix (one session for fix)'
    )
    .option(
      '--verify-timeout <ms>',
      'Timeout in ms for verify run and agent (default: 300000)'
    )
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }
        const resolvedPath = path.resolve(workspacePath);
        const timeoutMs =
          typeof options.verifyTimeout === 'string'
            ? parseInt(options.verifyTimeout, 10)
            : typeof options.verifyTimeout === 'number'
              ? options.verifyTimeout
              : DEFAULT_VERIFY_RUN_TIMEOUT_MS;
        if (isNaN(timeoutMs) || timeoutMs < 1000) {
          formatError('Invalid --verify-timeout');
          process.exit(1);
        }

        const config = await readProjectConfig(resolvedPath);
        if (!config.automations || typeof config.automations !== 'object') {
          config.automations = {};
        }
        if (!config.verify || typeof config.verify !== 'object') {
          config.verify = {};
        }
        const verify = config.verify as Record<string, unknown>;

        // --agent: one session to suggest config
        if (options.agent) {
          formatInfo('Running agent to suggest verify config (one session)...');
          const suggested = await runAgentSuggestVerifyConfig(resolvedPath, timeoutMs);
          if (suggested) {
            if (suggested.script !== undefined) {
              verify.script = suggested.script;
              formatInfo(`Agent set verify.script: ${verify.script}`);
            }
            if (suggested.agentPrompt !== undefined) {
              verify.agentPrompt = suggested.agentPrompt;
              formatInfo(`Agent set verify.agentPrompt: ${verify.agentPrompt ? '(custom)' : 'null'}`);
            }
          } else {
            formatInfo('Agent did not return valid JSON; leaving verify config unchanged.');
          }
        }

        if (typeof options.script === 'string' && options.script.trim()) {
          verify.script = options.script.trim();
          formatInfo(`Set verify.script: ${verify.script}`);
        }
        if (options.agentPrompt !== undefined) {
          verify.agentPrompt =
            typeof options.agentPrompt === 'string' ? options.agentPrompt.trim() || null : null;
          formatInfo(`Set verify.agentPrompt: ${verify.agentPrompt ? '(custom)' : 'null'}`);
        }
        if (options.detect) {
          const detected = await detectVerifyScript(resolvedPath);
          if (detected) {
            verify.script = detected;
            formatInfo(`Detected verify.script: ${detected}`);
          } else {
            formatInfo('No verify script detected from package.json');
          }
        }

        await writeProjectConfig(resolvedPath, config);
        formatSuccess(`Updated ${PROJECT_CONFIG_FILENAME}`);

        // --run: run verify; on failure ask to fix (one session for fix)
        if (options.run) {
          const scriptToRun =
            typeof verify.script === 'string' && verify.script.trim() ? String(verify.script).trim() : null;
          if (!scriptToRun) {
            formatError(
              'No verify script configured. Run with --script, --detect, or --agent first.'
            );
            process.exit(1);
          }
          formatInfo(`Running verify: ${scriptToRun}`);
          const result = await runVerifyScriptLocal(resolvedPath, scriptToRun, timeoutMs);
          if (result.ok) {
            formatSuccess('Verify passed.');
            return;
          }
          formatError('Verify failed.');
          formatInfo(result.stdout ? `stdout: ${result.stdout.slice(-500)}` : '');
          formatInfo(result.stderr ? `stderr: ${result.stderr.slice(-500)}` : '');

          const inquirer = await import('inquirer');
          const { startFix } = await inquirer.default.prompt<{ startFix: boolean }>([
            {
              type: 'confirm',
              name: 'startFix',
              message: 'Do you want to start the agent to fix the verify errors?',
              default: true,
            },
          ]);
          if (!startFix) {
            formatInfo('Skipped agent fix.');
            process.exit(1);
          }
          formatInfo('Running agent to fix (one session)...');
          await runAgentFixVerifyErrors(
            resolvedPath,
            result.stdout,
            result.stderr,
            scriptToRun,
            timeoutMs
          );
          formatInfo('Re-running verify...');
          const retry = await runVerifyScriptLocal(resolvedPath, scriptToRun, timeoutMs);
          if (retry.ok) {
            formatSuccess('Verify passed after fix.');
          } else {
            formatError('Verify still failed after agent fix.');
            process.exit(1);
          }
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });
}
