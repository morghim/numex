/**
 * Cursor Agent Service
 * Wrapper around Cursor CLI for agent operations
 * Uses the existing agent.ts implementation but adapted for new structure
 */

import { spawn, ChildProcess } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import { config } from '../config';
import { enhancePromptWithMCPTodo } from '../utils/prompt-mcp';
import { todoService } from './todo.service';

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

export interface SpawnAgentOptions {
  resumeSessionId?: string;
  mode?: 'plan' | 'ask';
  onSessionId?: (sessionId: string) => void;
  onError?: (error: Error) => void;
}

export interface SpawnAgentResult {
  sessionId: string | null;
  process: ChildProcess;
}

export class CursorAgentService {
  private agentCmd: string;

  constructor(agentCmd?: string) {
    this.agentCmd = agentCmd || config.agentCmd || '/home/github/.local/bin/agent';
  }

  /**
   * Verify agent command exists
   */
  async verifyAgent(): Promise<void> {
    try {
      await fs.access(this.agentCmd);
      console.log(`✅ Agent command found: ${this.agentCmd}`);
    } catch (e) {
      throw new Error(
        `Agent command not found at ${this.agentCmd}. Please set AGENT_CMD environment variable.`
      );
    }
  }

  /**
   * Spawn agent process and capture session ID from stream
   */
  async spawnAgent(
    prompt: string,
    workspacePath: string,
    options?: SpawnAgentOptions
  ): Promise<SpawnAgentResult> {
    await this.verifyAgent();

    // Convert workspace path to absolute path to prevent path resolution issues
    workspacePath = path.resolve(workspacePath);

    // Verify workspace path exists
    try {
      await fs.access(workspacePath);
      console.log(`✅ Workspace path verified: ${workspacePath}`);
    } catch (e) {
      throw new Error(`Workspace path does not exist or is not accessible: ${workspacePath}`);
    }

    // Build args safely (no shell parsing, no string-splitting).
    const args: string[] = ['--workspace', workspacePath];
    if (options?.resumeSessionId) {
      args.push('--resume', options.resumeSessionId);
    }
    if (options?.mode) {
      args.push('--mode', options.mode);
    }
    args.push('--print', '--output-format', 'stream-json', prompt);

    console.log(`🔧 Spawning agent: ${this.agentCmd} (args: ${args.slice(0, 6).join(' ')} ...)`);
    console.log(`📂 Working directory: ${workspacePath}`);

    let sessionId: string | null = null;
    let sessionIdFound = false;

    // Spawn process with workspace as cwd
    const child = spawn(this.agentCmd, args, {
      cwd: workspacePath,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PATH: `${process.env.PATH || ''}:/home/github/.local/bin`,
        PWD: workspacePath,
      },
    });

    console.log(`🔐 Agent process running in: ${workspacePath}`);

    // Read stdout line by line
    child.stdout?.on('data', (data: Buffer) => {
      const chunk = data.toString();
      const lines = chunk.split('\n').filter((l) => l.trim());

      for (const line of lines) {
        try {
          const parsed: AgentStreamEvent = JSON.parse(line);

          // Look for session_id in any event
          if (parsed.session_id && !sessionIdFound) {
            sessionId = parsed.session_id;
            sessionIdFound = true;
            console.log(`✅ Found session_id in stream: ${sessionId}`);
            if (options?.onSessionId) {
              options.onSessionId(sessionId);
            }
          }
        } catch (parseError) {
          // Skip invalid JSON lines
          continue;
        }
      }
    });

    // Collect stderr
    child.stderr?.on('data', (data: Buffer) => {
      const chunk = data.toString();
      console.log(`⚠️ Agent stderr: ${chunk.substring(0, 200)}`);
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
   * Spawn agent and collect response text from assistant messages
   */
  async spawnAgentAndCollectResponse(
    prompt: string,
    workspacePath: string,
    options?: {
      resumeSessionId?: string;
      timeout?: number;
      mode?: 'plan' | 'ask';
      taskId?: string;
    }
  ): Promise<string> {
    await this.verifyAgent();

    // Convert workspace path to absolute path to prevent path resolution issues
    workspacePath = path.resolve(workspacePath);

    // Load todos if taskId provided and enhance prompt with MCP todo instructions
    let enhancedPrompt = prompt;
    if (options?.taskId) {
      try {
        const todos = await todoService.getTodosByTask(workspacePath, options.taskId);
        enhancedPrompt = enhancePromptWithMCPTodo(prompt, todos);
      } catch (error: any) {
        // If todo loading fails, still enhance with MCP instructions (without todos)
        console.warn(`Failed to load todos for task ${options.taskId}: ${error.message}`);
        enhancedPrompt = enhancePromptWithMCPTodo(prompt);
      }
    } else {
      // Enhance prompt with MCP instructions even without taskId
      enhancedPrompt = enhancePromptWithMCPTodo(prompt);
    }

    // Verify workspace path exists
    try {
      await fs.access(workspacePath);
      console.log(`✅ Workspace path verified: ${workspacePath}`);
    } catch (e) {
      throw new Error(`Workspace path does not exist or is not accessible: ${workspacePath}`);
    }

    // Build args safely (no shell parsing, no string-splitting).
    const args: string[] = ['--workspace', workspacePath];
    if (options?.resumeSessionId) {
      args.push('--resume', options.resumeSessionId);
    }
    if (options?.mode) {
      args.push('--mode', options.mode);
    }
    args.push('--print', '--output-format', 'stream-json', prompt);

    console.log(`🔧 Spawning agent: ${this.agentCmd} (args: ${args.slice(0, 6).join(' ')} ...)`);
    console.log(`📂 Working directory: ${workspacePath}`);

    let collectedText = '';
    let hasError = false;
    let errorMessage = '';

    return new Promise<string>((resolve, reject) => {
      const child = spawn(this.agentCmd, args, {
        cwd: workspacePath,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          PATH: `${process.env.PATH || ''}:/home/github/.local/bin`,
          PWD: workspacePath,
        },
      });

      // Collect text from assistant messages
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
        console.log(`⚠️ Agent stderr: ${chunk.substring(0, 200)}`);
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

  private escapeShell(str: string): string {
    return `"${str.replace(/"/g, '\\"')}"`;
  }
}

// Export singleton instance
export const cursorAgentService = new CursorAgentService();
