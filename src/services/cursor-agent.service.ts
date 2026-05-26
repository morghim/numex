/**
 * Cursor Agent Service
 * Wrapper around Cursor CLI for agent operations
 * Uses the existing agent.ts implementation but adapted for new structure
 */

import { spawn, ChildProcess } from 'child_process';
import { logger } from '../utils/logger.js';
import { promises as fs } from 'fs';
import * as path from 'path';
import { config } from '../config/index.js';
import { enhancePromptWithMCPTodo } from '../utils/prompt-mcp.js';
import { todoService } from './todo.service.js';
import { subagentService, SubagentConfig } from './subagent.service.js';
import { countTokens } from '../utils/token-budget.js';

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
  model?: string; // Model to use (e.g., "anthropic/claude-3-5-sonnet-20241022")
  onSessionId?: (sessionId: string) => void;
  onError?: (error: Error) => void;
  customEnv?: Record<string, string>; // Custom environment variables to merge
}

export interface SpawnAgentResult {
  sessionId: string | null;
  process: ChildProcess;
}

/**
 * Result from spawning agent with MCP tool call information
 */
export interface AgentResponse {
  text: string;
  mcpToolCalls?: string[];
  prReviewToolCalled?: boolean;
  totalToolCalls?: number;
  /** Session ID from agent stream when available (Cursor chat session) */
  sessionId?: string;
}

export class CursorAgentService {
  private agentCmd: string;

  constructor(agentCmd?: string) {
    this.agentCmd = agentCmd || config.agentCmd || '/home/github/.local/bin/agent';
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
      logger.info(`✅ Workspace path verified: ${workspacePath}`);
    } catch (e) {
      throw Object.assign(new Error(`Workspace path does not exist or is not accessible: ${workspacePath}`), { cause: e });
    }

    // Build args safely (no shell parsing, no string-splitting).
    const args: string[] = ['--workspace', workspacePath];
    if (options?.resumeSessionId) {
      args.push('--resume', options.resumeSessionId);
    }
    if (options?.mode) {
      args.push('--mode', options.mode);
    }
    // Add model argument: use options.model, then config.model, default to 'auto'
    const modelToUse = (options?.model && options.model.trim()) ||
                       (config.model && config.model.trim()) ||
                       'auto';

    // opencode CLI does not support "auto" (fails with "Model not found: auto/"). When AGENT_CMD points to opencode and model is auto, omit --model.
    const isOpencode = this.agentCmd.includes('opencode') || (config.opencodeCmd && path.resolve(this.agentCmd) === path.resolve(config.opencodeCmd));
    if (modelToUse.toLowerCase() !== 'auto' || !isOpencode) {
      args.push('--model', modelToUse);
    }

    if (modelToUse.toLowerCase() === 'auto') {
      logger.info(`✅ Model: auto (default, explicitly passed to agent)`);
    } else {
      logger.info(`✅ Model configured: ${modelToUse}`);
    }

    // Auto-approve MCP servers and force-allow commands in headless/print mode
    // Without these flags, the agent cannot use MCP tools (e.g. GitHub MCP for PR reviews)
    args.push('--approve-mcps', '--force');
    args.push('--print', '--output-format', 'stream-json', prompt);

    // Enhanced logging with full command details
    logger.info(`🔧 Spawning agent: ${this.agentCmd}`);
    logger.info(`📂 Working directory: ${workspacePath}`);
    logger.info(`⚙️  Mode: ${options?.mode || 'plan'}`);
    if (modelToUse.toLowerCase() === 'auto') {
      logger.info(`🤖 Model: auto (using agent's default)`);
    } else {
      logger.info(`🤖 Model: ${modelToUse}`);
    }
    logger.info(`📝 Prompt length: ${prompt.length} characters (~${countTokens(prompt)} tokens)`);
    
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

    // Regex fallback for session id in raw text (e.g. "session_id":"..." or "sessionId":"...")
    const sessionIdRegex = /"(?:session_id|sessionId)"\s*:\s*"([a-zA-Z0-9_-]+)"/;

    // Spawn process with workspace as cwd
    const child = spawn(this.agentCmd, args, {
      cwd: workspacePath,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        ...(options?.customEnv || {}), // Merge custom environment variables
        PATH: `${process.env.PATH || ''}:/home/github/.local/bin`,
        PWD: workspacePath,
      },
    });

    logger.info(`🔐 Agent process running in: ${workspacePath}`);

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
   * Spawn agent and collect response text from assistant messages
   */
  async spawnAgentAndCollectResponse(
    prompt: string,
    workspacePath: string,
    options?: {
      resumeSessionId?: string;
      timeout?: number;
      mode?: 'plan' | 'ask';
      model?: string; // Model to use (e.g., "anthropic/claude-3-5-sonnet-20241022")
      taskId?: string;
      returnToolCallInfo?: boolean; // If true, return AgentResponse instead of string
      subagentConfigs?: SubagentConfig[]; // Subagent configurations for parallel execution
      customEnv?: Record<string, string>; // Custom environment variables to merge
      /** Project workspace path for todo DB; when set, todos are loaded from this path instead of workspacePath. */
      projectWorkspacePath?: string;
    }
  ): Promise<string | AgentResponse> {
    await this.verifyAgent();
    type ResolveT = string | AgentResponse;

    // Convert workspace path to absolute path to prevent path resolution issues
    workspacePath = path.resolve(workspacePath);

    // Check if prompt already has GitHub MCP instructions (from pr-reviewer-enhanced)
    // If it does, don't overwrite - preserve GitHub MCP and optionally append TODO MCP
    const hasGitHubMCP = prompt.includes('GitHub MCP Server') || 
                         prompt.includes('pull_request_review_write') ||
                         prompt.includes('MUST Submit review using GitHub MCP');

    // Enhance prompt with subagent instructions if provided
    let enhancedPrompt = prompt;
    if (options?.subagentConfigs && options.subagentConfigs.length > 0) {
      enhancedPrompt = subagentService.buildPromptWithSubagents(
        enhancedPrompt,
        options.subagentConfigs,
        workspacePath
      );
      logger.info(`✅ Enhanced prompt with ${options.subagentConfigs.length} subagent(s)`);
      logger.info(`   Workspace path included in subagent instructions: ${workspacePath}`);
    }

    const isResuming = !!options?.resumeSessionId;
    // Load todos from project DB when projectWorkspacePath is set (agent may run in a different workspace)
    const todoDbPath = options?.projectWorkspacePath ? path.resolve(options.projectWorkspacePath) : workspacePath;
    // Load todos if taskId provided and enhance prompt with MCP todo instructions
    if (options?.taskId) {
      try {
        logger.info(`📊 [Database] Loading todos from: ${todoDbPath}${todoDbPath !== workspacePath ? ` (agent workspace: ${workspacePath})` : ''}`);
        const todos = await todoService.getTodosByTask(todoDbPath, options.taskId);
        if (hasGitHubMCP) {
          // Prompt already has GitHub MCP, append TODO MCP instead of replacing
          const todoInstructions = enhancePromptWithMCPTodo('', todos, {
            resumingSession: isResuming,
            workspacePath: todoDbPath,
            taskId: options.taskId,
          });
          // Extract just the MCP instructions part (skip the empty base prompt)
          const todoMCPPart = todoInstructions.replace(/^## MCP Todo Server Integration/, '## Additional: MCP Todo Server Integration');
          enhancedPrompt = `${enhancedPrompt}\n\n${todoMCPPart}`;
          logger.info(`ℹ️  Prompt has GitHub MCP, appending TODO MCP instructions`);
        } else {
          enhancedPrompt = enhancePromptWithMCPTodo(enhancedPrompt, todos, {
            resumingSession: isResuming,
            workspacePath: todoDbPath,
            taskId: options.taskId,
          });
        }
      } catch (error: any) {
        // If todo loading fails, still enhance with MCP instructions (without todos)
        logger.warn(`Failed to load todos for task ${options.taskId}: ${error.message}`);
        if (!hasGitHubMCP) {
          enhancedPrompt = enhancePromptWithMCPTodo(enhancedPrompt, undefined, {
            resumingSession: isResuming,
            workspacePath: todoDbPath,
            taskId: options.taskId,
          });
        } else {
          logger.info(`ℹ️  Prompt has GitHub MCP, skipping TODO MCP enhancement`);
        }
      }
    } else {
      // Only enhance with TODO MCP if prompt doesn't already have GitHub MCP
      if (!hasGitHubMCP) {
        enhancedPrompt = enhancePromptWithMCPTodo(enhancedPrompt, undefined, {
          resumingSession: isResuming,
          workspacePath: todoDbPath,
        });
      } else {
        logger.info(`ℹ️  Prompt already has GitHub MCP instructions, preserving them`);
      }
    }

    // Tell agent which workspace_path to use for knowledge-base MCP tools (kb_list, kb_search, etc.)
    enhancedPrompt += `\n\n**Knowledge-base MCP:** For all kb_* tools (kb_list, kb_search, kb_semantic_search, kb_show, kb_delete, kb_update), use \`workspace_path\`: \`${workspacePath}\`.`;

    // Verify workspace path exists
    try {
      await fs.access(workspacePath);
      logger.info(`✅ Workspace path verified: ${workspacePath}`);
    } catch (e) {
      throw Object.assign(new Error(`Workspace path does not exist or is not accessible: ${workspacePath}`), { cause: e });
    }

    // Build args safely (no shell parsing, no string-splitting).
    const args: string[] = ['--workspace', workspacePath];
    if (options?.resumeSessionId) {
      args.push('--resume', options.resumeSessionId);
    }
    if (options?.mode) {
      args.push('--mode', options.mode);
    }
    // Add model argument: use options.model, then config.model, default to 'auto'
    const modelToUse = (options?.model && options.model.trim()) ||
                       (config.model && config.model.trim()) ||
                       'auto';

    // opencode CLI does not support "auto" (fails with "Model not found: auto/"). When AGENT_CMD points to opencode and model is auto, omit --model.
    const isOpencode = this.agentCmd.includes('opencode') || (config.opencodeCmd && path.resolve(this.agentCmd) === path.resolve(config.opencodeCmd));
    if (modelToUse.toLowerCase() !== 'auto' || !isOpencode) {
      args.push('--model', modelToUse);
    }

    if (modelToUse.toLowerCase() === 'auto') {
      logger.info(`✅ Model: auto (default, explicitly passed to agent)`);
    } else {
      logger.info(`✅ Model configured: ${modelToUse}`);
    }

    // Auto-approve MCP servers and force-allow commands in headless/print mode
    // Without these flags, the agent cannot use MCP tools (e.g. GitHub MCP for PR reviews)
    args.push('--approve-mcps', '--force');
    // FIX: Use enhancedPrompt instead of prompt to ensure agent receives all instructions
    args.push('--print', '--output-format', 'stream-json', enhancedPrompt);

    // Enhanced logging with full command details
    logger.info(`🔧 Spawning agent: ${this.agentCmd}`);
    logger.info(`📂 Working directory: ${workspacePath}`);
    logger.info(`⚙️  Mode: ${options?.mode || 'plan'}`);
    if (modelToUse.toLowerCase() === 'auto') {
      logger.info(`🤖 Model: auto (using agent's default)`);
    } else {
      logger.info(`🤖 Model: ${modelToUse}`);
    }
    logger.info(`📝 Prompt length: ${enhancedPrompt.length} characters (~${countTokens(enhancedPrompt)} tokens)`);
    
    // Display command args (truncate prompt in display if too long)
    const displayArgs = [...args];
    const promptIndex = displayArgs.length - 1;
    if (displayArgs[promptIndex] && displayArgs[promptIndex].length > 200) {
      const truncatedPrompt = displayArgs[promptIndex].substring(0, 200) + '...';
      displayArgs[promptIndex] = truncatedPrompt;
    }
    logger.info(`🔨 Command args: ${displayArgs.join(' ')}`);
    
    if (hasGitHubMCP) {
      logger.info(`✅ GitHub MCP instructions preserved in prompt`);
    }
    if (options?.taskId) {
      logger.info(`📋 Task ID: ${options.taskId}`);
    }
    if (options?.subagentConfigs && options.subagentConfigs.length > 0) {
      logger.info(`👥 Subagents: ${options.subagentConfigs.length} configured`);
    }

    let collectedText = '';
    const stderrChunks: string[] = [];
    let hasError = false;
    let errorMessage = '';
    let toolCallsDetected = 0;
    const mcpToolCallsSet = new Set<string>();
    let prReviewToolCalled = false;
    let streamSessionId: string | null = null;

    // Helper function to validate if a name is an actual MCP tool
    const isValidMCPToolName = (name: string | null | undefined): boolean => {
      if (!name || typeof name !== 'string') return false;
      
      // Must start with mcp_ to be an MCP tool
      if (name.startsWith('mcp_')) {
        return true;
      }
      
      // Cursor MCP structure: camelCase tool names ending with "ToolCall"
      // e.g., "listMcpResourcesToolCall", "getGithubFileContentsToolCall"
      if (name.endsWith('ToolCall') || name.includes('ToolCall')) {
        // Check if it contains MCP-related keywords
        const lowerName = name.toLowerCase();
        if (lowerName.includes('mcp') || 
            lowerName.includes('github') || 
            lowerName.includes('tool') ||
            lowerName.includes('resource') ||
            lowerName.includes('pull') ||
            lowerName.includes('request') ||
            lowerName.includes('review') ||
            lowerName.includes('file') ||
            lowerName.includes('search')) {
          return true;
        }
      }
      
      // Known GitHub MCP tool patterns (without mcp_ prefix)
      const knownGitHubMCPTools = [
        'github_',
        'pull_request',
        'get_pull_request',
        'list_pull_request_files',
        'get_file_contents',
        'search_code',
        'pull_request_review_write',
        'add_comment_to_pending_review',
        'get_pull_request_diff',
        'list_mcp_resources',
        'list_mcp',
      ];
      
      // Check if it matches known patterns (case-insensitive)
      const lowerName = name.toLowerCase();
      if (knownGitHubMCPTools.some(pattern => lowerName.includes(pattern.toLowerCase()))) {
        return true;
      }
      
      return false;
    };

    // Helper function to normalize tool name to standard format
    const normalizeToolName = (name: string): string => {
      if (!name || typeof name !== 'string') return '';
      
      // Remove common prefixes/suffixes
      let normalized = name.toLowerCase().trim();
      
      // Remove mcp_ prefix if present
      if (normalized.startsWith('mcp_')) {
        normalized = normalized.substring(4);
      }
      
      // Remove ToolCall suffix if present
      if (normalized.endsWith('toolcall')) {
        normalized = normalized.substring(0, normalized.length - 8);
      }
      
      // Convert camelCase to snake_case
      normalized = normalized.replace(/([A-Z])/g, '_$1').toLowerCase();
      
      // Remove duplicate underscores
      normalized = normalized.replace(/_+/g, '_');
      
      // Remove leading/trailing underscores
      normalized = normalized.replace(/^_+|_+$/g, '');
      
      return normalized;
    };

    // Map prompt tool names to actual MCP tool name patterns
    const TOOL_NAME_MAP: Record<string, string[]> = {
      'pull_request_review_write': [
        'mcp_github_pull_request_review_write',
        'mcp_githubPullRequestReviewWrite',
        'pullRequestReviewWriteToolCall',
        'pull_request_review_write',
      ],
      'add_comment_to_pending_review': [
        'mcp_github_add_comment_to_pending_review',
        'mcp_githubAddCommentToPendingReview',
        'addCommentToPendingReviewToolCall',
        'add_comment_to_pending_review',
      ],
      'pull_request_read': [
        'mcp_github_pull_request_read',
        'mcp_githubPullRequestRead',
        'pullRequestReadToolCall',
        'get_pull_request',
      ],
    };

    // Check if detected tool matches any expected tool name
    const isExpectedTool = (detectedName: string, expectedName: string): boolean => {
      const normalized = normalizeToolName(detectedName);
      const normalizedExpected = normalizeToolName(expectedName);
      
      // Direct match
      if (normalized === normalizedExpected) {
        return true;
      }
      
      // Check against known patterns
      const patterns = TOOL_NAME_MAP[expectedName] || [expectedName];
      return patterns.some(pattern => {
        const normalizedPattern = normalizeToolName(pattern);
        return normalized === normalizedPattern;
      });
    };

    // Helper function to check if tool is the review submission tool
    const isReviewSubmissionTool = (toolName: string): boolean => {
      if (!toolName) return false;
      
      // Filter out common false positives
      const falsePositives = [
        'cd', 'ls', 'pwd', 'cat', 'grep', 'find', 'mkdir', 'rm', 'cp', 'mv',
        '.yml', '.yaml', '.json', '.ts', '.js', '.md', '.txt',
        'bug_report', 'error', 'warning', 'info', 'log',
      ];
      
      if (falsePositives.some(fp => toolName.includes(fp) || toolName === fp)) {
        return false;
      }
      
      // If it has file extension, it's not a tool
      if (toolName.includes('.') && !toolName.startsWith('mcp_')) {
        return false;
      }
      
      // Check if it matches review submission tool patterns
      return isExpectedTool(toolName, 'pull_request_review_write') ||
             toolName.toLowerCase().includes('review_write') ||
             toolName.toLowerCase().includes('submit_review');
    };

    // Helper function to extract tool name from parsed object
    const extractToolName = (parsed: any): string | null => {
      // Try various possible locations for tool name
      const candidates: string[] = [];
      
      // Direct tool_name field
      if (parsed.tool_name && typeof parsed.tool_name === 'string') {
        candidates.push(parsed.tool_name);
      }
      
      // tool_call object - check multiple possible structures
      if (parsed.tool_call) {
        // Standard structure: tool_call.name
        if (parsed.tool_call.name && typeof parsed.tool_call.name === 'string') {
          candidates.push(parsed.tool_call.name);
        }
        // Alternative: tool_call.tool_name
        if (parsed.tool_call.tool_name && typeof parsed.tool_call.tool_name === 'string') {
          candidates.push(parsed.tool_call.tool_name);
        }
        // Alternative: tool_call.function (common in some MCP implementations)
        if (parsed.tool_call.function && typeof parsed.tool_call.function === 'string') {
          candidates.push(parsed.tool_call.function);
        }
        // Alternative: tool_call.tool?.name
        if (parsed.tool_call.tool?.name && typeof parsed.tool_call.tool.name === 'string') {
          candidates.push(parsed.tool_call.tool.name);
        }
        // Alternative: tool_call.id (sometimes used as identifier)
        // Note: We'll validate this is a valid MCP tool name later
        if (parsed.tool_call.id && typeof parsed.tool_call.id === 'string' && parsed.tool_call.id.startsWith('mcp_')) {
          candidates.push(parsed.tool_call.id);
        }
        
        // Cursor MCP structure: tool name is a KEY of tool_call object
        // Example: { "tool_call": { "listMcpResourcesToolCall": { "args": {...} } } }
        // This happens when Cursor uses camelCase tool names as object keys
        if (typeof parsed.tool_call === 'object' && 
            !Array.isArray(parsed.tool_call) && 
            parsed.tool_call !== null &&
            !parsed.tool_call.name && 
            !parsed.tool_call.tool_name && 
            !parsed.tool_call.function) {
          const toolCallKeys = Object.keys(parsed.tool_call);
          
          // If tool_call has keys and none of the standard properties exist,
          // the tool name is likely one of the keys
          if (toolCallKeys.length > 0) {
            // Helper to convert camelCase to snake_case and add mcp_ prefix if needed
            const normalizeToolName = (key: string): string => {
              // Convert camelCase to snake_case
              // e.g., "listMcpResourcesToolCall" -> "list_mcp_resources_tool_call"
              const snakeCase = key.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
              
              // If it doesn't start with mcp_, try to infer it
              if (!snakeCase.startsWith('mcp_')) {
                // Check if it contains MCP-related patterns
                if (snakeCase.includes('mcp') || snakeCase.includes('github') || snakeCase.includes('tool')) {
                  // Try adding mcp_ prefix
                  return `mcp_${snakeCase}`;
                }
              }
              
              return snakeCase;
            };
            
            // Try each key as a potential tool name
            for (const key of toolCallKeys) {
              // Use the key as-is first
              candidates.push(key);
              
              // Also try normalized version
              const normalized = normalizeToolName(key);
              if (normalized !== key) {
                candidates.push(normalized);
              }
            }
          }
        }
      }
      
      // tool object
      if (parsed.tool?.name && typeof parsed.tool.name === 'string') {
        candidates.push(parsed.tool.name);
      }
      
      // message.tool_calls array
      if (parsed.message?.tool_calls?.[0]?.name && typeof parsed.message.tool_calls[0].name === 'string') {
        candidates.push(parsed.message.tool_calls[0].name);
      }
      // Also check message.tool_calls[0].function
      if (parsed.message?.tool_calls?.[0]?.function && typeof parsed.message.tool_calls[0].function === 'string') {
        candidates.push(parsed.message.tool_calls[0].function);
      }
      
      // Only check parsed.name if it's in a tool call context
      if ((parsed.type === 'tool_call' || parsed.type === 'tool' || parsed.tool_name) && 
          parsed.name && typeof parsed.name === 'string') {
        candidates.push(parsed.name);
      }
      
      // Check if there's a tool_name field in nested structures using regex
      const jsonStr = JSON.stringify(parsed);
      const toolNameMatch = jsonStr.match(/"tool_name"\s*:\s*"([^"]+)"/);
      if (toolNameMatch && toolNameMatch[1]) {
        candidates.push(toolNameMatch[1]);
      }
      // Also check for "function" field (common in MCP)
      const functionMatch = jsonStr.match(/"function"\s*:\s*"([^"]+)"/);
      if (functionMatch && functionMatch[1] && functionMatch[1].startsWith('mcp_')) {
        candidates.push(functionMatch[1]);
      }
      
      // Validate each candidate and return the first valid MCP tool name
      for (const candidate of candidates) {
        if (isValidMCPToolName(candidate)) {
          return candidate;
        }
      }
      
      return null;
    };

    // Log the exact workspace path that will be used for --workspace flag and cwd
    const workspaceArgIndex = args.indexOf('--workspace');
    const workspaceArgValue = workspaceArgIndex >= 0 ? args[workspaceArgIndex + 1] : 'NOT_FOUND';
    logger.info(`🔑 [SPAWN] CRITICAL PATH CHECK before agent spawn:`);
    logger.info(`   cwd (working directory): ${workspacePath}`);
    logger.info(`   --workspace arg value: ${workspaceArgValue}`);
    logger.info(`   PWD env var: ${workspacePath}`);
    logger.info(`   Agent binary: ${this.agentCmd}`);
    logger.info(`   Task ID: ${options?.taskId || 'none'}`);

    return new Promise<ResolveT>((resolve, reject) => {
      const child = spawn(this.agentCmd, args, {
        cwd: workspacePath,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          ...(options?.customEnv || {}), // Merge custom environment variables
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
            const parsed: any = JSON.parse(line);

            // Detect tool calls (MCP tools) - only process actual tool call events
            const isToolCallEvent = parsed.type === 'tool_call' || 
                                   parsed.type === 'tool' || 
                                   (parsed.message && parsed.message.tool_calls) ||
                                   parsed.tool_name ||
                                   (parsed.name && parsed.name.includes('mcp_'));
            
            if (isToolCallEvent) {
              const toolName = extractToolName(parsed);
              
              if (toolName && isValidMCPToolName(toolName)) {
                toolCallsDetected++;
                mcpToolCallsSet.add(toolName);
                logger.info(`🔧 [MCP Tool Call] ${toolName}`);
                
                // Check if it's the PR review submission tool using improved matching
                if (isReviewSubmissionTool(toolName)) {
                  prReviewToolCalled = true;
                  logger.info(`✅ Agent is calling PR review submission tool!`);
                }
              } else if (toolName) {
                // Log filtered out false positives for debugging
                logger.info(`⚠️  [Filtered] Not an MCP tool: ${toolName}`);
              } else {
                // Log the raw event for debugging if we can't extract tool name
                if (hasGitHubMCP) {
                  logger.info(`🔧 [MCP Tool Call] (unable to extract tool name from event)`);
                  logger.info(`   Event type: ${parsed.type}, keys: ${Object.keys(parsed).join(', ')}`);
                  
                  // Log tool_call structure if it exists
                  if (parsed.tool_call) {
                    logger.info(`   tool_call structure: ${JSON.stringify(parsed.tool_call, null, 2)}`);
                  }
                  
                  // Log a sample of the event structure (truncated for readability)
                  try {
                    const eventSample = {
                      type: parsed.type,
                      subtype: parsed.subtype,
                      tool_call: parsed.tool_call ? {
                        keys: Object.keys(parsed.tool_call),
                        hasName: !!parsed.tool_call.name,
                        hasToolName: !!parsed.tool_call.tool_name,
                        hasFunction: !!parsed.tool_call.function,
                        hasTool: !!parsed.tool_call.tool,
                        hasId: !!parsed.tool_call.id,
                      } : undefined,
                    };
                    logger.info(`   Event sample: ${JSON.stringify(eventSample, null, 2)}`);
                  } catch (e) {
                    // Ignore JSON stringify errors
                  }
                }
              }
              
              // Also check the full JSON for PR review tool mentions
              const jsonStr = JSON.stringify(parsed);
              if (jsonStr.includes('pull_request_review') || jsonStr.includes('review_write')) {
                prReviewToolCalled = true;
                logger.info(`✅ Agent is calling PR review MCP tool! (detected in JSON)`);
              }
            }

            // Collect text from assistant messages
            if (parsed.type === 'assistant' && parsed.message) {
              const content = parsed.message.content;
              if (Array.isArray(content)) {
                for (const part of content) {
                  if (part.type === 'text' && part.text) {
                    collectedText += part.text;
                  }
                  // Check for tool calls in content
                  if (part.type === 'tool_call' || part.tool_call_id) {
                    const toolName = part.name;
                      if (toolName && typeof toolName === 'string' && isValidMCPToolName(toolName)) {
                      toolCallsDetected++;
                      mcpToolCallsSet.add(toolName);
                      logger.info(`🔧 [MCP Tool Call in content #${toolCallsDetected}] ${toolName}`);
                      if (isReviewSubmissionTool(toolName)) {
                        prReviewToolCalled = true;
                        logger.info(`✅ Agent is calling PR review submission tool!`);
                      }
                    }
                  }
                }
              } else if (typeof content === 'string') {
                collectedText += content;
              }
            }

            // Capture session_id from stream (same as spawnAgent)
            if (parsed.session_id && !streamSessionId) {
              streamSessionId = parsed.session_id;
              logger.info(`✅ Found session_id in stream: ${streamSessionId}`);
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
        stderrChunks.push(chunk);
        logger.info(`⚠️ Agent stderr: ${chunk.substring(0, 200)}`);
      });

      const toResult = (text: string): ResolveT =>
        streamSessionId ? { text, sessionId: streamSessionId } : text;

      // Timeout
      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        if (collectedText.trim()) {
          resolve(toResult(collectedText.trim()));
        } else {
          reject(new Error('Agent command timed out with no response'));
        }
      }, options?.timeout || 5 * 60 * 1000);

      child.on('exit', (code, signal) => {
        clearTimeout(timeout);
        
        // Log MCP tool call summary if GitHub MCP was expected
        if (hasGitHubMCP) {
          const uniqueToolNames = Array.from(mcpToolCallsSet);
          logger.info(`📊 MCP Tool Call Summary:`);
          logger.info(`   Total tool calls detected: ${toolCallsDetected}`);
          logger.info(`   Unique MCP tools called: ${uniqueToolNames.length > 0 ? uniqueToolNames.join(', ') : 'none'}`);
          if (prReviewToolCalled) {
            logger.info(`   ✅ PR review tool was called`);
          } else {
            logger.warn(`   ⚠️  Agent did NOT call pull_request_review_write MCP tool!`);
            logger.warn(`   ⚠️  This means the review was not submitted via MCP.`);
            if (uniqueToolNames.length > 0) {
              logger.info(`   ℹ️  Tools that were called: ${uniqueToolNames.join(', ')}`);
              logger.warn(`   ⚠️  Agent called MCP tools but not the review submission tool`);
              logger.warn(`   Expected: pull_request_review_write or similar`);
            } else {
              logger.warn(`   ⚠️  No MCP tool calls detected at all`);
              logger.warn(`   Possible causes:`);
              logger.warn(`   1. MCP server not available to agent`);
              logger.warn(`   2. Agent tool-calling disabled`);
              logger.warn(`   3. Agent running in restricted environment`);
              logger.warn(`   4. Tool names don't match available tools`);
            }
          }
        }
        
        if (hasError) {
          reject(new Error(`Agent error: ${errorMessage}`));
        } else if (collectedText.trim()) {
          resolve(toResult(collectedText.trim()));
        } else if (code !== 0) {
          const stderrText = stderrChunks.length
            ? stderrChunks.join('').trim().slice(-1200)
            : '';
          const hint = [
            'Agent process exited without returning text.',
            'Check: 1) AGENT_CMD path and that the binary runs (e.g. agent --help), 2) MODEL and API keys, 3) workspace path is valid.',
          ].join(' ');
          const msg = stderrText
            ? `Agent command exited with code ${code}${signal ? `, signal ${signal}` : ''}. ${hint} Stderr (last 1200 chars): ${stderrText}`
            : `Agent command exited with code ${code}${signal ? `, signal ${signal}` : ''}. ${hint}`;
          reject(new Error(msg));
        } else {
          resolve(toResult(collectedText.trim() || 'Agent completed but returned no text response.'));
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
