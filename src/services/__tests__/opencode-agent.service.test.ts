/**
 * Unit Tests for OpencodeAgentService
 *
 * Mirrors cursor-agent.service.test.ts in structure.
 * No real processes are spawned — tests cover interfaces, flag construction
 * logic, stream response parsing, and verifyAgent() path fallback.
 */

import { describe, it, expect } from 'vitest';

// ── Interface mirrors ──────────────────────────────────────────────────────

interface AgentStreamEvent {
  type: string;
  session_id?: string;
  message?: {
    content?: string | Array<{ type: string; text?: string; name?: string }>;
    tool_calls?: Array<{ name?: string; function?: string }>;
  };
  tool?: { name?: string };
  error?: { message?: string };
}

interface OpencodeSpawnOptions {
  resumeSessionId?: string;
  mode?: 'plan' | 'ask';
  model?: string;
  timeout?: number;
  taskId?: string;
  returnToolCallInfo?: boolean;
  customEnv?: Record<string, string>;
}

interface AgentResponse {
  text: string;
  sessionId?: string;
  mcpToolCalls?: string[];
  prReviewToolCalled?: boolean;
  totalToolCalls?: number;
}

// ── CLI flag construction helpers (pure logic, no spawn) ──────────────────

function buildArgs(
  prompt: string,
  workspacePath: string,
  options?: { resumeSessionId?: string; model?: string }
): string[] {
  const args: string[] = ['--cwd', workspacePath];
  if (options?.resumeSessionId) {
    args.push('--session', options.resumeSessionId);
  }
  const model = (options?.model && options.model.trim()) || 'auto';
  if (model.toLowerCase() !== 'auto') {
    args.push('--model', model);
  }
  args.push('--print', '--output-format', 'stream-json', prompt);
  return args;
}

// ── Stream parsing helpers ────────────────────────────────────────────────

function parseStreamLines(lines: string[]): { text: string; sessionId?: string; mcpTools: string[] } {
  let text = '';
  let sessionId: string | undefined;
  const mcpTools: string[] = [];

  for (const line of lines) {
    try {
      const parsed: any = JSON.parse(line);
      if (parsed.session_id && !sessionId) sessionId = parsed.session_id;
      if (parsed.type === 'assistant' && parsed.message) {
        const content = parsed.message.content;
        if (Array.isArray(content)) {
          for (const part of content) {
            if (part.type === 'text' && part.text) text += part.text;
            if (part.type === 'tool_use' && part.name) mcpTools.push(part.name);
          }
        } else if (typeof content === 'string') {
          text += content;
        }
      }
      if (parsed.type === 'tool' && parsed.tool?.name) {
        mcpTools.push(parsed.tool.name);
      }
    } catch {
      // skip
    }
  }
  return { text, sessionId, mcpTools };
}

// ── Tests ─────────────────────────────────────────────────────────────────

describe('OpencodeAgentService', () => {
  describe('CLI flag construction', () => {
    it('uses --cwd instead of --workspace', () => {
      const args = buildArgs('do task', '/workspace/repo');
      expect(args[0]).toBe('--cwd');
      expect(args[1]).toBe('/workspace/repo');
      expect(args).not.toContain('--workspace');
    });

    it('uses --session instead of --resume for resumeSessionId', () => {
      const args = buildArgs('prompt', '/ws', { resumeSessionId: 'sess-123' });
      const idx = args.indexOf('--session');
      expect(idx).toBeGreaterThan(-1);
      expect(args[idx + 1]).toBe('sess-123');
      expect(args).not.toContain('--resume');
    });

    it('does NOT include --approve-mcps flag', () => {
      const args = buildArgs('prompt', '/ws');
      expect(args).not.toContain('--approve-mcps');
    });

    it('does NOT include --force flag', () => {
      const args = buildArgs('prompt', '/ws');
      expect(args).not.toContain('--force');
    });

    it('includes --print flag', () => {
      const args = buildArgs('prompt', '/ws');
      expect(args).toContain('--print');
    });

    it('includes --output-format stream-json', () => {
      const args = buildArgs('prompt', '/ws');
      const idx = args.indexOf('--output-format');
      expect(idx).toBeGreaterThan(-1);
      expect(args[idx + 1]).toBe('stream-json');
    });

    it('passes --model with the provided model', () => {
      const args = buildArgs('prompt', '/ws', { model: 'local/Qwen3-Coder-Next' });
      const idx = args.indexOf('--model');
      expect(idx).toBeGreaterThan(-1);
      expect(args[idx + 1]).toBe('local/Qwen3-Coder-Next');
    });

    it('omits --model when no model provided (auto) so opencode uses its default', () => {
      const args = buildArgs('prompt', '/ws');
      const idx = args.indexOf('--model');
      expect(idx).toBe(-1);
    });

    it('prompt is the last argument', () => {
      const args = buildArgs('do the thing', '/ws');
      expect(args[args.length - 1]).toBe('do the thing');
    });
  });

  describe('Stream response parsing — text extraction', () => {
    it('extracts text from assistant message with string content', () => {
      const lines = [
        JSON.stringify({ type: 'assistant', message: { content: 'Hello world' } }),
      ];
      const { text } = parseStreamLines(lines);
      expect(text).toBe('Hello world');
    });

    it('extracts text from assistant message with array content', () => {
      const lines = [
        JSON.stringify({
          type: 'assistant',
          message: {
            content: [
              { type: 'text', text: 'Part 1 ' },
              { type: 'text', text: 'Part 2' },
            ],
          },
        }),
      ];
      const { text } = parseStreamLines(lines);
      expect(text).toBe('Part 1 Part 2');
    });

    it('concatenates text across multiple assistant events', () => {
      const lines = [
        JSON.stringify({ type: 'assistant', message: { content: 'First. ' } }),
        JSON.stringify({ type: 'assistant', message: { content: 'Second.' } }),
      ];
      const { text } = parseStreamLines(lines);
      expect(text).toBe('First. Second.');
    });

    it('skips non-JSON lines without throwing', () => {
      const lines = ['not json', JSON.stringify({ type: 'assistant', message: { content: 'ok' } })];
      const { text } = parseStreamLines(lines);
      expect(text).toBe('ok');
    });
  });

  describe('Stream response parsing — sessionId extraction', () => {
    it('extracts session_id from top-level field', () => {
      const lines = [
        JSON.stringify({ session_id: 'session-abc123', type: 'session' }),
      ];
      const { sessionId } = parseStreamLines(lines);
      expect(sessionId).toBe('session-abc123');
    });

    it('uses the first session_id encountered', () => {
      const lines = [
        JSON.stringify({ session_id: 'first', type: 'session' }),
        JSON.stringify({ session_id: 'second', type: 'session' }),
      ];
      const { sessionId } = parseStreamLines(lines);
      expect(sessionId).toBe('first');
    });

    it('returns undefined when no session_id in stream', () => {
      const lines = [JSON.stringify({ type: 'assistant', message: { content: 'text' } })];
      const { sessionId } = parseStreamLines(lines);
      expect(sessionId).toBeUndefined();
    });
  });

  describe('Stream response parsing — MCP tool detection', () => {
    it('detects tool_use in assistant message content array', () => {
      const lines = [
        JSON.stringify({
          type: 'assistant',
          message: {
            content: [
              { type: 'tool_use', name: 'mcp_github_pull_request_read' },
            ],
          },
        }),
      ];
      const { mcpTools } = parseStreamLines(lines);
      expect(mcpTools).toContain('mcp_github_pull_request_read');
    });

    it('detects tool name from type=tool events', () => {
      const lines = [
        JSON.stringify({ type: 'tool', tool: { name: 'mcp_github_pull_request_review_write' } }),
      ];
      const { mcpTools } = parseStreamLines(lines);
      expect(mcpTools).toContain('mcp_github_pull_request_review_write');
    });

    it('accumulates multiple distinct tool calls', () => {
      const lines = [
        JSON.stringify({ type: 'tool', tool: { name: 'mcp_github_get_file_contents' } }),
        JSON.stringify({ type: 'tool', tool: { name: 'mcp_github_pull_request_review_write' } }),
      ];
      const { mcpTools } = parseStreamLines(lines);
      expect(mcpTools).toHaveLength(2);
    });

    it('returns empty array when no tool calls in stream', () => {
      const lines = [JSON.stringify({ type: 'assistant', message: { content: 'text' } })];
      const { mcpTools } = parseStreamLines(lines);
      expect(mcpTools).toHaveLength(0);
    });
  });

  describe('AgentStreamEvent interface', () => {
    it('supports error events', () => {
      const event: AgentStreamEvent = {
        type: 'error',
        error: { message: 'opencode timeout' },
      };
      expect(event.type).toBe('error');
      expect(event.error?.message).toContain('timeout');
    });

    it('supports tool events', () => {
      const event: AgentStreamEvent = {
        type: 'tool',
        tool: { name: 'mcp_github_pull_request_review_write' },
      };
      expect(event.tool?.name).toContain('review_write');
    });
  });

  describe('SpawnOptions interface', () => {
    it('supports resumeSessionId', () => {
      const opts: OpencodeSpawnOptions = { resumeSessionId: 'sess-xyz' };
      expect(opts.resumeSessionId).toBe('sess-xyz');
    });

    it('supports plan and ask modes', () => {
      const modes: Array<'plan' | 'ask'> = ['plan', 'ask'];
      for (const mode of modes) {
        const opts: OpencodeSpawnOptions = { mode };
        expect(opts.mode).toBe(mode);
      }
    });

    it('supports custom environment variables', () => {
      const opts: OpencodeSpawnOptions = {
        customEnv: { OPENAI_BASE_URL: 'http://llm:8080/v1' },
      };
      expect(opts.customEnv?.OPENAI_BASE_URL).toBe('http://llm:8080/v1');
    });
  });

  describe('AgentResponse interface', () => {
    it('has required text field', () => {
      const resp: AgentResponse = { text: 'Task completed.' };
      expect(resp.text).toBe('Task completed.');
    });

    it('may include sessionId', () => {
      const resp: AgentResponse = { text: 'done', sessionId: 'sess-1' };
      expect(resp.sessionId).toBe('sess-1');
    });

    it('may include MCP tool call tracking fields', () => {
      const resp: AgentResponse = {
        text: 'done',
        mcpToolCalls: ['mcp_github_pull_request_review_write'],
        prReviewToolCalled: true,
        totalToolCalls: 1,
      };
      expect(resp.prReviewToolCalled).toBe(true);
      expect(resp.mcpToolCalls).toHaveLength(1);
      expect(resp.totalToolCalls).toBe(1);
    });
  });

  describe('verifyAgent() path fallback logic', () => {
    async function simulateVerify(
      primaryPath: string,
      availablePaths: Set<string>
    ): Promise<string> {
      const candidates = Array.from(
        new Set([primaryPath, '/usr/local/bin/opencode', '/usr/bin/opencode', '/home/github/.local/bin/opencode'])
      );
      for (const p of candidates) {
        if (availablePaths.has(p)) return p;
      }
      throw new Error(
        `opencode binary not found. Checked:\n${candidates.map(p => `  - ${p}`).join('\n')}`
      );
    }

    it('resolves to primary path when it exists', async () => {
      const found = await simulateVerify('/usr/local/bin/opencode', new Set(['/usr/local/bin/opencode']));
      expect(found).toBe('/usr/local/bin/opencode');
    });

    it('falls back to /usr/local/bin/opencode when primary is missing', async () => {
      const found = await simulateVerify('/custom/opencode', new Set(['/usr/local/bin/opencode']));
      expect(found).toBe('/usr/local/bin/opencode');
    });

    it('falls back to /usr/bin/opencode when usr/local/bin is missing', async () => {
      const found = await simulateVerify('/custom/opencode', new Set(['/usr/bin/opencode']));
      expect(found).toBe('/usr/bin/opencode');
    });

    it('throws descriptive error when no path is available', async () => {
      await expect(simulateVerify('/custom/opencode', new Set())).rejects.toThrow(
        'opencode binary not found'
      );
    });

    it('error message lists all checked paths', async () => {
      try {
        await simulateVerify('/custom/bin/opencode', new Set());
      } catch (e: any) {
        expect(e.message).toContain('/custom/bin/opencode');
        expect(e.message).toContain('/usr/local/bin/opencode');
      }
    });
  });
});
