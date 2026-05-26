/**
 * OpenCode Agent Service
 * Wrapper around the `opencode` CLI for agent operations.
 * Mirrors CursorAgentService interface so AgentRuntimeRouter can delegate to either.
 *
 * Key CLI differences vs Cursor agent:
 *   --cwd <path>      instead of --workspace <path>
 *   --session <id>    instead of --resume <id>
 *   No --approve-mcps or --force flags (opencode manages MCP approval internally)
 *   --output-format stream-json and --print remain the same
 */

import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger.js';
import { config } from '../config/index.js';
import { enhancePromptWithMCPTodo } from '../utils/prompt-mcp.js';
import { todoService } from './todo.service.js';
import { subagentService, type SubagentConfig } from './subagent.service.js';
import type { AgentResponse } from './cursor-agent.service.js';
import { countTokens } from '../utils/token-budget.js';

export class OpencodeAgentService {
  private agentCmd: string;

  constructor(agentCmd?: string) {
    this.agentCmd = agentCmd || config.opencodeCmd || '/usr/local/bin/opencode';
  }

  /**
   * Verify opencode binary exists.
   * Falls back through a list of well-known paths.
   */
  async verifyAgent(): Promise<void> {
    const candidates = Array.from(
      new Set([
        this.agentCmd,
        '/usr/local/bin/opencode',
        '/usr/bin/opencode',
        '/home/github/.local/bin/opencode',
      ])
    );

    let found: string | null = null;
    for (const p of candidates) {
      try {
        await fs.access(p);
        found = p;
        break;
      } catch {
        // try next
      }
    }

    if (!found) {
      throw new Error(
        `opencode binary not found. Checked:\n${candidates.map(p => `  - ${p}`).join('\n')}\n\nSet OPENCODE_CMD env var or install opencode: npm install -g opencode-ai`
      );
    }

    if (found !== this.agentCmd) {
      logger.info(`opencode found at alternative path: ${found} (primary: ${this.agentCmd})`);
      this.agentCmd = found;
    }
    logger.info(`opencode binary verified: ${this.agentCmd}`);
  }

  /**
   * Build CLI args for opencode.
   * Model is injected via environment variable OPENCODE_MODEL (read by opencode from env)
   * and as --model flag if supported, matching cursor-agent behaviour.
   */
  private buildArgs(
    prompt: string,
    workspacePath: string,
    options?: {
      resumeSessionId?: string;
      model?: string;
      mode?: 'plan' | 'ask';
    }
  ): string[] {
    // opencode v1+ uses the `run` subcommand with --dir and --format
    const args: string[] = ['run', '--dir', workspacePath];

    // opencode v1+ requires session IDs in "ses_..." format; skip stale UUID-format IDs
    if (options?.resumeSessionId && options.resumeSessionId.startsWith('ses')) {
      args.push('--session', options.resumeSessionId);
    } else if (options?.resumeSessionId) {
      logger.warn(`Skipping invalid opencode session ID (expected "ses..." prefix): ${options.resumeSessionId}`);
    }

    const modelToUse =
      (options?.model && options.model.trim()) ||
      (config.model && config.model.trim()) ||
      'auto';

    // opencode does not support "auto" as a model (treats it as provider and fails with "Model not found: auto/").
    // Omit --model when auto so opencode uses its own default.
    if (modelToUse.toLowerCase() !== 'auto') {
      args.push('--model', modelToUse);
    }

    args.push('--format', 'json', prompt);
    return args;
  }

  /**
   * Spawn opencode and collect the full assistant response.
   * Returns a plain string when the stream has no session_id,
   * or an AgentResponse object when session_id is present.
   */
  async spawnAgentAndCollectResponse(
    prompt: string,
    workspacePath: string,
    options?: {
      resumeSessionId?: string;
      timeout?: number;
      mode?: 'plan' | 'ask';
      model?: string;
      taskId?: string;
      returnToolCallInfo?: boolean;
      customEnv?: Record<string, string>;
      /** Subagent configurations — injected as structured instructions into the prompt */
      subagentConfigs?: SubagentConfig[];
      /** Project workspace path for todo DB; when set, todos are loaded from this path instead of workspacePath. */
      projectWorkspacePath?: string;
    }
  ): Promise<string | AgentResponse> {
    await this.verifyAgent();
    type ResolveT = string | AgentResponse;

    workspacePath = path.resolve(workspacePath);

    try {
      await fs.access(workspacePath);
    } catch (e) {
      throw Object.assign(
        new Error(`Workspace path does not exist: ${workspacePath}`),
        { cause: e }
      );
    }

    // Enhance prompt with subagent instructions if provided (mirrors cursor-agent behaviour)
    let enhancedPrompt = prompt;
    if (options?.subagentConfigs && options.subagentConfigs.length > 0) {
      enhancedPrompt = subagentService.buildPromptWithSubagents(
        enhancedPrompt,
        options.subagentConfigs,
        workspacePath
      );
      logger.info(`opencode: enhanced prompt with ${options.subagentConfigs.length} subagent(s)`);
    }

    // Enhance prompt with MCP todo instructions (mirrors cursor-agent behaviour)
    const hasGitHubMCP =
      enhancedPrompt.includes('GitHub MCP Server') ||
      enhancedPrompt.includes('pull_request_review_write') ||
      enhancedPrompt.includes('MUST Submit review using GitHub MCP');

    const isResuming = !!(options?.resumeSessionId && options.resumeSessionId.startsWith('ses'));
    const todoDbPath = options?.projectWorkspacePath ? path.resolve(options.projectWorkspacePath) : workspacePath;
    if (options?.taskId) {
      try {
        const todos = await todoService.getTodosByTask(todoDbPath, options.taskId);
        if (hasGitHubMCP) {
          const todoInstructions = enhancePromptWithMCPTodo('', todos, {
            resumingSession: isResuming,
            workspacePath: todoDbPath,
            taskId: options.taskId,
          });
          const todoMCPPart = todoInstructions.replace(
            /^## MCP Todo Server Integration/,
            '## Additional: MCP Todo Server Integration'
          );
          enhancedPrompt = `${enhancedPrompt}\n\n${todoMCPPart}`;
        } else {
          enhancedPrompt = enhancePromptWithMCPTodo(enhancedPrompt, todos, {
            resumingSession: isResuming,
            workspacePath: todoDbPath,
            taskId: options.taskId,
          });
        }
      } catch (error: any) {
        logger.warn(`Failed to load todos for task ${options.taskId}: ${error.message}`);
        if (!hasGitHubMCP) {
          enhancedPrompt = enhancePromptWithMCPTodo(enhancedPrompt, undefined, {
            resumingSession: isResuming,
            workspacePath: todoDbPath,
            taskId: options.taskId,
          });
        }
      }
    } else if (!hasGitHubMCP) {
      enhancedPrompt = enhancePromptWithMCPTodo(enhancedPrompt, undefined, {
        resumingSession: isResuming,
        workspacePath: todoDbPath,
      });
    }

    const modelToUse =
      (options?.model && options.model.trim()) ||
      (config.model && config.model.trim()) ||
      'auto';

    const args = this.buildArgs(enhancedPrompt, workspacePath, {
      resumeSessionId: options?.resumeSessionId,
      model: modelToUse,
      mode: options?.mode,
    });

    const promptTokenCount = countTokens(enhancedPrompt);
    logger.info(`Spawning opencode: ${this.agentCmd}`);
    logger.info(`Working directory: ${workspacePath}`);
    logger.info(`Model: ${modelToUse}`);
    logger.info(`Prompt length: ${enhancedPrompt.length} characters (~${promptTokenCount} tokens)`);

    // If a local model base URL is configured, pass it to opencode via env
    const extraEnv: Record<string, string> = {};
    if (config.localModelBaseUrl) {
      extraEnv['OPENAI_BASE_URL'] = config.localModelBaseUrl;
      logger.info(`Local model base URL: ${config.localModelBaseUrl}`);
    }

    return new Promise<ResolveT>((resolve, reject) => {
      const child = spawn(this.agentCmd, args, {
        cwd: workspacePath,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          ...(options?.customEnv || {}),
          ...extraEnv,
          PATH: `${process.env.PATH || ''}:/home/github/.local/bin`,
          PWD: workspacePath,
        },
      });

      let collectedText = '';
      let hasError = false;
      let errorMessage = '';
      let streamSessionId: string | null = null;
      const mcpToolCallsSet = new Set<string>();
      let prReviewToolCalled = false;
      let toolCallsDetected = 0;

      child.stdout?.on('data', (data: Buffer) => {
        const lines = data.toString().split('\n').filter(l => l.trim());
        for (const line of lines) {
          try {
            const parsed: any = JSON.parse(line);

            // Session ID extraction
            const sessionIdField = parsed.sessionID ?? parsed.session_id;
            if (sessionIdField && !streamSessionId) {
              streamSessionId = sessionIdField;
              logger.info(`Session ID from opencode stream: ${streamSessionId}`);
            }

            // opencode v1 stream-json event schema:
            //   { type: "text",     part: { type: "text",     text: "..." } }
            //   { type: "tool_use", part: { type: "tool",     tool: "bash", callID: "...", state: { input, output } } }
            //   { type: "error",    error: { name, data: { message } } }

            // Collect assistant text
            if (parsed.type === 'text' && parsed.part?.text) {
              collectedText += parsed.part.text;
            }

            // Tool use events
            if (parsed.type === 'tool_use' && parsed.part) {
              const toolName = parsed.part.tool ?? parsed.part.name ?? parsed.part.callID;
              if (toolName) {
                toolCallsDetected++;
                mcpToolCallsSet.add(toolName);
                if (toolName.includes('pull_request_review_write') || toolName.includes('review_write')) {
                  prReviewToolCalled = true;
                }
              }
            }

            // Error events
            if (parsed.type === 'error') {
              hasError = true;
              errorMessage =
                parsed.error?.data?.message ??
                parsed.error?.message ??
                (typeof parsed.message === 'string' ? parsed.message : 'Unknown error');
            }
          } catch {
            // skip non-JSON lines
          }
        }
      });

      let stderrBuffer = '';
      child.stderr?.on('data', (data: Buffer) => {
        const chunk = data.toString();
        stderrBuffer += chunk;
        logger.warn(`opencode stderr: ${chunk.substring(0, 500)}`);
      });

      const toResult = (text: string): ResolveT => {
        if (!options?.returnToolCallInfo && !streamSessionId) return text;
        return {
          text,
          sessionId: streamSessionId ?? undefined,
          mcpToolCalls: Array.from(mcpToolCallsSet),
          prReviewToolCalled,
          totalToolCalls: toolCallsDetected,
        };
      };

      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        if (collectedText.trim()) {
          resolve(toResult(collectedText.trim()));
        } else {
          reject(new Error('opencode timed out with no response'));
        }
      }, options?.timeout || 5 * 60 * 1000);

      child.on('exit', (code, signal) => {
        clearTimeout(timeout);
        if (hasError) {
          reject(new Error(`opencode error: ${errorMessage}`));
        } else if (collectedText.trim()) {
          resolve(toResult(collectedText.trim()));
        } else if (code !== 0) {
          const stderrDetail = stderrBuffer.trim() ? ` | stderr: ${stderrBuffer.trim().substring(0, 500)}` : '';
          reject(new Error(`opencode exited with code ${code}, signal ${signal}${stderrDetail}`));
        } else {
          resolve(toResult(collectedText.trim() || 'opencode completed but returned no text response.'));
        }
      });
    });
  }
}

export const opencodeAgentService = new OpencodeAgentService();
