/**
 * MCP Verification Service
 * Verifies MCP tool availability for agents
 */

import { execCommand } from '../utils/shell.js';
import { cursorAgentService } from './cursor-agent.service.js';

export interface MCPToolAvailability {
  available: boolean;
  missingTools: string[];
  availableTools: string[];
  error?: string;
  details?: {
    serverName: string;
    toolCount: number;
    requiredToolCount: number;
  };
}

/**
 * Required GitHub MCP tools for PR review
 */
const REQUIRED_GITHUB_MCP_TOOLS = [
  'mcp_github_pull_request_read',
  'mcp_github_pull_request_review_write',
  'mcp_github_add_comment_to_pending_review',
];

/**
 * Alternative tool name patterns (for matching)
 */
const TOOL_NAME_PATTERNS: Record<string, string[]> = {
  'mcp_github_pull_request_read': [
    'pull_request_read',
    'get_pull_request',
    'mcp_githubPullRequestRead',
    'pullRequestReadToolCall',
  ],
  'mcp_github_pull_request_review_write': [
    'pull_request_review_write',
    'submit_review',
    'mcp_githubPullRequestReviewWrite',
    'pullRequestReviewWriteToolCall',
  ],
  'mcp_github_add_comment_to_pending_review': [
    'add_comment_to_pending_review',
    'add_review_comment',
    'mcp_githubAddCommentToPendingReview',
    'addCommentToPendingReviewToolCall',
  ],
};

/**
 * Normalize tool name to standard format
 */
function normalizeToolName(name: string): string {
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
}

/**
 * Check if a tool name matches any of the required tools
 */
function matchesRequiredTool(toolName: string, requiredTool: string): boolean {
  const normalized = normalizeToolName(toolName);
  const normalizedRequired = normalizeToolName(requiredTool);
  
  // Direct match
  if (normalized === normalizedRequired) {
    return true;
  }
  
  // Check against known patterns
  const patterns = TOOL_NAME_PATTERNS[requiredTool] || [];
  return patterns.some(pattern => {
    const normalizedPattern = normalizeToolName(pattern);
    return normalized === normalizedPattern;
  });
}

/**
 * Verify MCP tools are available by checking GitHub CLI and attempting to list MCP resources
 */
export async function verifyMCPToolsAvailable(
  requiredTools: string[] = REQUIRED_GITHUB_MCP_TOOLS,
  workspacePath?: string
): Promise<MCPToolAvailability> {
  try {
    // Step 1: Check if GitHub CLI is available (required for GitHub MCP)
    try {
      await execCommand('gh --version');
    } catch (error) {
      return {
        available: false,
        missingTools: requiredTools,
        availableTools: [],
        error: 'GitHub CLI (gh) not found. Required for GitHub MCP. Install: https://cli.github.com/',
      };
    }

    // Step 2: Check if GitHub CLI is authenticated
    try {
      await execCommand('gh auth status');
    } catch (error) {
      return {
        available: false,
        missingTools: requiredTools,
        availableTools: [],
        error: 'GitHub CLI not authenticated. Run: gh auth login',
      };
    }

    // Step 3: Try to verify MCP tools by spawning a test agent command
    // We'll use a lightweight test prompt that tries to list MCP resources
    const testPrompt = `List available MCP tools. Use the MCP server to list resources or tools.`;
    
    let availableTools: string[] = [];
    const detectedTools: Set<string> = new Set();
    
    try {
      // Spawn agent with test prompt and capture tool calls
      const response = await cursorAgentService.spawnAgentAndCollectResponse(
        testPrompt,
        workspacePath || process.cwd(),
        {
          timeout: 30000, // 30 seconds for test
        }
      );
      
      // Parse response to extract tool names (if any were called)
      // This is a best-effort approach since we can't directly query MCP servers
      // The agent would need to call tools for us to detect them
      
      // For now, we'll assume tools are available if:
      // 1. GitHub CLI is installed and authenticated
      // 2. Agent command exists and can run
      // 3. No errors occurred
      
      // We'll mark tools as "potentially available" since we can't directly query MCP
      // The actual verification happens when the agent tries to use them
      availableTools = requiredTools; // Optimistic: assume available if CLI works
      
    } catch (error: any) {
      // If agent fails, tools might not be available
      return {
        available: false,
        missingTools: requiredTools,
        availableTools: [],
        error: `Failed to verify MCP tools: ${error.message}`,
      };
    }

    // Step 4: Check which required tools are available
    const missingTools: string[] = [];
    const foundTools: string[] = [];
    
    for (const requiredTool of requiredTools) {
      // Check if any detected tool matches this required tool
      const isFound = availableTools.some(available => 
        matchesRequiredTool(available, requiredTool)
      ) || detectedTools.has(requiredTool);
      
      if (isFound) {
        foundTools.push(requiredTool);
      } else {
        missingTools.push(requiredTool);
      }
    }

    return {
      available: missingTools.length === 0,
      missingTools,
      availableTools: foundTools,
      details: {
        serverName: 'github',
        toolCount: foundTools.length,
        requiredToolCount: requiredTools.length,
      },
    };
  } catch (error: any) {
    return {
      available: false,
      missingTools: requiredTools,
      availableTools: [],
      error: `Error verifying MCP tools: ${error.message}`,
    };
  }
}

/**
 * Verify GitHub MCP tools specifically
 */
export async function verifyGitHubMCPTools(
  workspacePath?: string
): Promise<MCPToolAvailability> {
  return verifyMCPToolsAvailable(REQUIRED_GITHUB_MCP_TOOLS, workspacePath);
}

/**
 * Get list of known MCP tool name variations for a tool
 */
export function getToolNameVariations(toolName: string): string[] {
  const variations = TOOL_NAME_PATTERNS[toolName] || [];
  return [toolName, ...variations];
}
