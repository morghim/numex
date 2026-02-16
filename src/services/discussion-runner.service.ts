/**
 * Discussion Runner Service
 * Runs agent-led discussion for an epic/issue (CLI-triggered). Fetches issue context,
 * builds a discussion prompt, runs the discussion agent(s), and returns the result.
 * Supports single-agent or multi-agent (role-based turns) and optional per-turn output.
 */

import { container } from '../container.js';
import { logger } from '../utils/logger.js';
import { getIssueDetailsForPrompt } from '../webhook/utils/activity-wrappers.js';

export interface RunDiscussionForIssueParams {
  repo: string;
  issueNumber: number;
  workspacePath: string;
  /** When true, run multiple role-based turns (planner, reviewer, etc.) and combine into final summary. */
  multiAgent?: boolean;
  /** When true, caller should post only the final summary (not each agent turn). Used by CLI for --post-final. */
  postOnlyFinal?: boolean;
}

export interface RunDiscussionForIssueResult {
  success: boolean;
  discussionMarkdown?: string;
  /** Each agent/role turn (only when multiAgent and for use when postOnlyFinal is false). */
  agentTurns?: string[];
  error?: string;
}

const DISCUSSION_PROMPT_PREFIX = `You are leading a discussion about this epic/issue. Consider:
- Scope and boundaries
- Risks and dependencies
- Alternative approaches
- Open questions and recommendations

Summarize the discussion and your recommendations in clear markdown. Keep it concise but actionable.

---

Epic/Issue context:

`;

/** Default roles for multi-agent discussion (each runs as a separate turn with role in prompt). */
const DEFAULT_MULTI_AGENT_ROLES = ['planner', 'reviewer'];

function getMultiAgentRoles(): string[] {
  const env = process.env.DISCUSSION_AGENT_TYPES;
  if (env && env.trim()) {
    return env.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return DEFAULT_MULTI_AGENT_ROLES;
}

/**
 * Run single-agent discussion: one prompt, one response.
 */
async function runSingleAgentDiscussion(
  context: string,
  workspacePath: string
): Promise<{ markdown: string }> {
  const prompt = DISCUSSION_PROMPT_PREFIX + context;
  const agentProcess = container.agentProcess;
  const timeoutMs = 10 * 60 * 1000; // 10 min
  const responseText = await agentProcess.spawnAgentAndCollectResponse(prompt, workspacePath, {
    mode: 'ask',
    timeout: timeoutMs,
  });
  if (!responseText || !responseText.trim()) {
    throw new Error('Agent returned empty response');
  }
  let markdown = responseText.trim();
  if (markdown.length > 50000) {
    markdown = markdown.substring(0, 50000) + `\n\n... (truncated)`;
  }
  return { markdown };
}

/**
 * Run multi-agent discussion: multiple role-based turns, then final summary.
 */
async function runMultiAgentDiscussion(
  context: string,
  workspacePath: string
): Promise<{ markdown: string; turns: string[] }> {
  const roles = getMultiAgentRoles();
  const agentProcess = container.agentProcess;
  const timeoutPerTurn = 6 * 60 * 1000; // 6 min per turn
  const turns: string[] = [];

  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const previousText = turns.length
      ? `Previous participants in this discussion:\n\n${turns.map((t, j) => `**${roles[j]}:**\n${t}`).join('\n\n')}\n\n---\n\nNow, as the **${role}**, add your perspective and recommendations (concise markdown):`
      : `As the **${role}**, start the discussion. Consider scope, risks, and alternatives. Reply in concise markdown.`;
    const prompt = `Epic/Issue context:\n\n${context}\n\n---\n\n${previousText}`;
    logger.info('Discussion turn', { role, turn: i + 1, total: roles.length });
    const responseText = await agentProcess.spawnAgentAndCollectResponse(prompt, workspacePath, {
      mode: 'ask',
      timeout: timeoutPerTurn,
    });
    const text = (responseText || '').trim();
    if (text) {
      turns.push(text.length > 20000 ? text.substring(0, 20000) + '\n\n...(truncated)' : text);
    }
  }

  // Final summarizer turn: condense all turns into one summary
  const summaryPrompt = `Epic/Issue context:\n\n${context}\n\n---\n\nDiscussion so far:\n\n${turns.map((t, j) => `**${roles[j]}:**\n${t}`).join('\n\n')}\n\n---\n\nAs the final step, provide a single concise summary in markdown: key points, recommendations, and open questions. No need to repeat the full discussion.`;
  const finalText = await agentProcess.spawnAgentAndCollectResponse(summaryPrompt, workspacePath, {
    mode: 'ask',
    timeout: timeoutPerTurn,
  });
  const finalMarkdown = (finalText || '').trim();
  const summary = finalMarkdown
    ? (finalMarkdown.length > 50000 ? finalMarkdown.substring(0, 50000) + '\n\n...(truncated)' : finalMarkdown)
    : turns[turns.length - 1] ?? '';

  return { markdown: summary, turns };
}

/**
 * Run agent-led discussion for the given issue. Fetches issue title/body,
 * builds context, runs single- or multi-agent discussion, and returns the result.
 */
export async function runDiscussionForIssue(
  params: RunDiscussionForIssueParams
): Promise<RunDiscussionForIssueResult> {
  const { repo, issueNumber, workspacePath, multiAgent = false, postOnlyFinal = true } = params;

  try {
    logger.info('Running discussion for issue', { repo, issueNumber, workspacePath, multiAgent });

    const details = await getIssueDetailsForPrompt(repo, issueNumber);
    const context = [
      `Title: ${details.title || '(no title)'}`,
      details.url ? `URL: ${details.url}` : '',
      details.body ? `Description:\n${details.body}` : 'Description: (empty)',
    ]
      .filter(Boolean)
      .join('\n\n');

    if (multiAgent) {
      const { markdown, turns } = await runMultiAgentDiscussion(context, workspacePath);
      return {
        success: true,
        discussionMarkdown: markdown,
        agentTurns: postOnlyFinal ? undefined : turns,
      };
    }

    const { markdown } = await runSingleAgentDiscussion(context, workspacePath);
    return { success: true, discussionMarkdown: markdown };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error('Discussion runner failed', { repo, issueNumber, error: message });
    return { success: false, error: message };
  }
}
