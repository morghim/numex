/**
 * Agent Process Service
 * Handles spawning and managing agent processes (CLI subprocess management).
 * Renamed from agent.ts to avoid naming conflict with agent.service.ts (DB-backed agent management).
 *
 * The agent process runs with NODE_ENV=development by default (so npm install includes devDependencies).
 * Do not rely on inheriting the worker's NODE_ENV (e.g. production); use customEnv to override if needed.
 */

import { spawn, ChildProcess } from 'child_process';
import { promises as fs } from 'fs';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

export interface AgentStreamEvent {
  type: string;
  session_id?: string;
  message?: {
    content?: string | Array<{ type: string; text?: string }>;
  };
  error?: {
    message?: string;
  };
}

export class AgentProcessService {
  private agentCmd: string;

  constructor(agentCmd?: string) {
    this.agentCmd = agentCmd || config.agentCmd;
  }

  /**
   * Verify agent command exists
   * Checks multiple possible paths as fallback
   */
  async verifyAgent(): Promise<void> {
    // List of possible agent paths to check (in order of preference)
    const possiblePaths = [
      this.agentCmd, // User-specified or config path
      '/usr/local/bin/agent', // Common container path
      '/root/.local/bin/agent', // Root user path in containers
      '/home/github/.local/bin/agent', // Host development path
    ];

    // Remove duplicates while preserving order
    const uniquePaths = Array.from(new Set(possiblePaths));

    let foundPath: string | null = null;
    const checkedPaths: string[] = [];

    for (const path of uniquePaths) {
      checkedPaths.push(path);
      try {
        await fs.access(path);
        foundPath = path;
        break;
      } catch (e) {
        // Continue to next path
        continue;
      }
    }

    if (foundPath) {
      // Update agentCmd to the found path if it's different
      if (foundPath !== this.agentCmd) {
        logger.info(`ℹ️  Agent command found at alternative path: ${foundPath} (was looking for: ${this.agentCmd})`);
        this.agentCmd = foundPath;
      }
      logger.info(`✅ Agent command found: ${this.agentCmd}`);
    } else {
      throw new Error(
        `Agent command not found. Checked paths:\n${checkedPaths.map(p => `  - ${p}`).join('\n')}\n\nPlease set AGENT_CMD environment variable to the correct path.`
      );
    }
  }

  /**
   * Spawn agent process and capture session ID from stream.
   * NODE_ENV: Process runs with NODE_ENV=development by default (so npm install gets devDependencies); use options.customEnv to override.
   */
  async spawnAgent(
    prompt: string,
    workspacePath: string,
    options?: {
      resumeSessionId?: string;
      mode?: 'plan' | 'ask';
      model?: string; // Model to use (e.g., "anthropic/claude-3-5-sonnet-20241022")
      onSessionId?: (sessionId: string) => void;
      onError?: (error: Error) => void;
      customEnv?: Record<string, string>; // Custom environment variables to merge (can override NODE_ENV)
    }
  ): Promise<{ sessionId: string | null; process: ChildProcess }> {
    await this.verifyAgent();

    // Verify workspace path exists and is accessible
    try {
      const { promises: fs } = await import('fs');
      await fs.access(workspacePath);
      logger.info(`✅ Workspace path verified: ${workspacePath}`);
    } catch (e) {
      throw Object.assign(new Error(`Workspace path does not exist or is not accessible: ${workspacePath}`), { cause: e });
    }

    // Build args safely (no shell parsing). This prevents markdown backticks
    // in prompts from triggering shell command substitution (e.g. `/fix`).
    const args: string[] = ['--workspace', workspacePath];
    if (options?.resumeSessionId) args.push('--resume', options.resumeSessionId);
    if (options?.mode) args.push('--mode', options.mode);
    // Add model argument: use options.model, then config.model, default to 'auto'
    // Check for both undefined and empty string values
    const modelToUse = (options?.model && options.model.trim()) || 
                       (config.model && config.model.trim()) || 
                       'auto';
    
    // Always pass --model flag to ensure agent uses explicit value
    args.push('--model', modelToUse);
    
    if (modelToUse.toLowerCase() === 'auto') {
      logger.info(`✅ Model: auto (default, explicitly passed to agent)`);
    } else {
      logger.info(`✅ Model configured: ${modelToUse}`);
    }
    
    args.push('--print', '--output-format', 'stream-json', prompt);

    // Enhanced logging with full command details
    logger.info(`🔧 Spawning agent: ${this.agentCmd}`);
    logger.info(`📂 Working directory: ${workspacePath}`);
    logger.info(`🔐 Using --workspace flag: ${workspacePath}`);
    if (options?.mode) {
      logger.info(`⚙️  Mode: ${options.mode}`);
    }
    if (modelToUse.toLowerCase() === 'auto') {
      logger.info(`🤖 Model: auto (using agent's default)`);
    } else {
      logger.info(`🤖 Model: ${modelToUse}`);
    }
    logger.info(`📝 Prompt length: ${prompt.length} characters`);
    
    // Display command args (truncate prompt in display if too long)
    const displayArgs = [...args];
    const promptIndex = displayArgs.length - 1;
    if (displayArgs[promptIndex] && displayArgs[promptIndex].length > 200) {
      const truncatedPrompt = displayArgs[promptIndex].substring(0, 200) + '...';
      displayArgs[promptIndex] = truncatedPrompt;
    }
    logger.info(`🔨 Command args: ${displayArgs.join(' ')}`);
    
    let sessionId: string | null = null;
    let sessionIdFound = false;
    let rawStdoutBuffer = '';

    // Extract session id from JSON object (top-level or nested)
    const extractSessionIdFromObject = (obj: any): string | null => {
      if (!obj || typeof obj !== 'object') return null;
      if (typeof obj.session_id === 'string' && obj.session_id.trim()) return obj.session_id.trim();
      if (typeof obj.sessionId === 'string' && obj.sessionId.trim()) return obj.sessionId.trim();
      for (const key of ['data', 'payload', 'message', 'event', 'body']) {
        const val = obj[key];
        if (val && typeof val === 'object') {
          const nested = extractSessionIdFromObject(val);
          if (nested) return nested;
        }
      }
      return null;
    };

    // Regex fallback for session id in raw text
    const sessionIdRegex = /"(?:session_id|sessionId)"\s*:\s*"([a-zA-Z0-9_-]+)"/;

    // IMPORTANT: Set cwd to workspacePath to ensure agent runs in snapshot, not original repo.
    // NODE_ENV=development so agent's npm install includes devDependencies; customEnv can override.
    const child = spawn(this.agentCmd, args, {
      cwd: workspacePath, // This ensures agent runs in snapshot workspace, not original repo
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        NODE_ENV: 'development',
        ...(options?.customEnv || {}),
        PATH: `${process.env.PATH || ''}:/home/github/.local/bin`,
        // Explicitly set PWD to ensure agent knows where it's running
        PWD: workspacePath,
      },
    });
    
    // Log the actual working directory the process will use
    logger.info(`🔐 Agent process will run in: ${workspacePath}`);
    logger.info(`🔐 PWD environment variable set to: ${workspacePath}`);

    // Read stdout line by line; also accumulate raw output for regex fallback
    child.stdout?.on('data', (data: Buffer) => {
      const chunk = data.toString();
      if (!sessionIdFound) rawStdoutBuffer += chunk;

      const lines = chunk.split('\n').filter((l) => l.trim());

      for (const line of lines) {
        try {
          const parsed: AgentStreamEvent = JSON.parse(line);

          // Look for session_id in any event (top-level or nested)
          const sid = extractSessionIdFromObject(parsed);
          if (sid && !sessionIdFound) {
            sessionId = sid;
            sessionIdFound = true;
            logger.info(`✅ Found session_id in stream: ${sessionId}`);
            if (options?.onSessionId) {
              options.onSessionId(sessionId);
            }
          }
        } catch (parseError) {
          // Skip invalid JSON lines
          continue;
        }
      }

      // Fallback: try regex on accumulated stdout if no session_id from JSON yet
      if (!sessionIdFound && rawStdoutBuffer.length > 0) {
        const match = rawStdoutBuffer.match(sessionIdRegex);
        if (match && match[1]) {
          sessionId = match[1];
          sessionIdFound = true;
          logger.info(`✅ Found session_id via regex in stream: ${sessionId}`);
          if (options?.onSessionId) {
            options.onSessionId(sessionId);
          }
        }
      }
    });

    // Collect stderr
    child.stderr?.on('data', (data: Buffer) => {
      const chunk = data.toString();
      logger.info(`⚠️ Agent stderr: ${chunk.substring(0, 200)}`);
    });

    // Handle process exit
    child.on('exit', (code, signal) => {
      if (code !== 0 && !sessionIdFound) {
        const error = new Error(`Agent command exited with code ${code}, signal ${signal}`);
        if (options?.onError) {
          options.onError(error);
        }
      }
    });

    return { sessionId, process: child };
  }

  /**
   * Spawn agent and collect response text from assistant messages.
   * NODE_ENV: Process runs with NODE_ENV=development by default (so npm install gets devDependencies); use options.customEnv to override.
   */
  async spawnAgentAndCollectResponse(
    prompt: string,
    workspacePath: string,
    options?: {
      resumeSessionId?: string;
      timeout?: number;
      mode?: 'plan' | 'ask';
      model?: string; // Model to use (e.g., "anthropic/claude-3-5-sonnet-20241022")
      customEnv?: Record<string, string>; // Custom environment variables to merge (can override NODE_ENV)
    }
  ): Promise<string> {
    await this.verifyAgent();

    // Verify workspace path exists and is accessible
    try {
      const { promises: fs } = await import('fs');
      await fs.access(workspacePath);
      logger.info(`✅ Workspace path verified: ${workspacePath}`);
    } catch (e) {
      throw Object.assign(new Error(`Workspace path does not exist or is not accessible: ${workspacePath}`), { cause: e });
    }

    // Build args safely (no shell parsing).
    const args: string[] = ['--workspace', workspacePath];
    if (options?.resumeSessionId) args.push('--resume', options.resumeSessionId);
    if (options?.mode) args.push('--mode', options.mode);
    // Add model argument: use options.model, then config.model, default to 'auto'
    // Check for both undefined and empty string values
    const modelToUse = (options?.model && options.model.trim()) || 
                       (config.model && config.model.trim()) || 
                       'auto';
    
    // Always pass --model flag to ensure agent uses explicit value
    args.push('--model', modelToUse);
    
    if (modelToUse.toLowerCase() === 'auto') {
      logger.info(`✅ Model: auto (default, explicitly passed to agent)`);
    } else {
      logger.info(`✅ Model configured: ${modelToUse}`);
    }
    
    args.push('--print', '--output-format', 'stream-json', prompt);

    // Enhanced logging with full command details
    logger.info(`🔧 Spawning agent: ${this.agentCmd}`);
    logger.info(`📂 Working directory: ${workspacePath}`);
    logger.info(`🔐 Using --workspace flag: ${workspacePath}`);
    logger.info(`🔐 Agent will ONLY work in: ${workspacePath}`);
    if (options?.mode) {
      logger.info(`⚙️  Mode: ${options.mode}`);
    }
    if (modelToUse.toLowerCase() === 'auto') {
      logger.info(`🤖 Model: auto (using agent's default)`);
    } else {
      logger.info(`🤖 Model: ${modelToUse}`);
    }
    logger.info(`📝 Prompt length: ${prompt.length} characters`);
    
    // Display command args (truncate prompt in display if too long)
    const displayArgs = [...args];
    const promptIndex = displayArgs.length - 1;
    if (displayArgs[promptIndex] && displayArgs[promptIndex].length > 200) {
      const truncatedPrompt = displayArgs[promptIndex].substring(0, 200) + '...';
      displayArgs[promptIndex] = truncatedPrompt;
    }
    logger.info(`🔨 Command args: ${displayArgs.join(' ')}`);

    let collectedText = '';
    let hasError = false;
    let errorMessage = '';

    return new Promise<string>((resolve, reject) => {
      // IMPORTANT: Set cwd to workspacePath to ensure agent runs in snapshot, not original repo.
      // NODE_ENV=development so agent's npm install includes devDependencies; customEnv can override.
      const child = spawn(this.agentCmd, args, {
        cwd: workspacePath, // This ensures agent runs in snapshot workspace, not original repo
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          NODE_ENV: 'development',
          ...(options?.customEnv || {}),
          PATH: `${process.env.PATH || ''}:/home/github/.local/bin`,
          // Explicitly set PWD to ensure agent knows where it's running
          PWD: workspacePath,
        },
      });

      // Collect text from assistant messages in stream-json
      child.stdout?.on('data', (data: Buffer) => {
        const chunk = data.toString();
        const lines = chunk.split('\n').filter((l) => l.trim());

        for (const line of lines) {
          try {
            const parsed: AgentStreamEvent = JSON.parse(line);

            // Collect text from assistant messages
            if (parsed.type === 'assistant' && parsed.message) {
              const content = parsed.message.content;
              if (Array.isArray(content)) {
                for (const part of content) {
                  if (part.type === 'text' && part.text) {
                    collectedText += part.text;
                  }
                }
              } else if (typeof content === 'string') {
                collectedText += content;
              }
            }

            // Check for errors
            if (parsed.type === 'error' || parsed.type === 'message.error') {
              hasError = true;
              const msg =
                parsed.error?.message ??
                (typeof parsed.message === 'string'
                  ? parsed.message
                  : parsed.message
                  ? JSON.stringify(parsed.message)
                  : undefined);
              errorMessage = msg || 'Unknown error';
            }
          } catch (parseError) {
            // Skip invalid JSON lines
            continue;
          }
        }
      });

      child.stderr?.on('data', (data: Buffer) => {
        const chunk = data.toString();
        logger.info(`⚠️ Agent stderr: ${chunk.substring(0, 200)}`);
      });

      // Timeout
      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        if (collectedText.trim()) {
          resolve(collectedText.trim());
        } else {
          reject(new Error('Agent command timed out with no response'));
        }
      }, options?.timeout || 5 * 60 * 1000);

      child.on('exit', (code, signal) => {
        clearTimeout(timeout);
        if (hasError) {
          reject(new Error(`Agent error: ${errorMessage}`));
        } else if (collectedText.trim()) {
          resolve(collectedText.trim());
        } else if (code !== 0) {
          reject(new Error(`Agent command exited with code ${code}, signal ${signal}`));
        } else {
          resolve(collectedText.trim() || 'Agent completed but returned no text response.');
        }
      });
    });
  }
}

// Export singleton instance
export const agentProcessService = new AgentProcessService();

/** @deprecated Use agentProcessService instead */
export const agentService = agentProcessService;
