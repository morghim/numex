/**
 * Discuss Service
 * Two modes:
 *   1. Expert — single agent answers a workspace question, posts to GitHub Discussion.
 *   2. Agent Debate — N randomly-selected models debate in a GitHub Discussion thread
 *      with threaded replies, then vote on the best answer.
 */

import { container } from '../container.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { analyzeCodebase } from './codebase-analysis.service.js';
import { buildPromptContext } from '../utils/prompt-context-builder.js';
import {
  createDiscussion,
  listDiscussionComments,
  postDiscussionComment,
  replyToDiscussionComment,
  type DiscussionInfo,
  type DiscussionCommentInfo,
} from './github/discussions.js';

// ── Types ───────────────────────────────────────────────────────────────────

export interface ExpertDiscussionParams {
  topic: string;
  workspacePath: string;
  repo: string;
  /** Skip creating a GitHub Discussion (dry-run / local only). */
  skipPost?: boolean;
}

export interface ExpertDiscussionResult {
  summary: string;
  discussionUrl?: string;
  /** Non-empty when the agent needs more info from the user. */
  followUpQuestions?: string[];
}

export interface AgentDebateParams {
  topic: string;
  workspacePath: string;
  repo: string;
  maxModels?: number;
  maxReplies?: number;
  modelPool?: string[];
  skipPost?: boolean;
  /** Called after each notable event so the CLI can log progress. */
  onProgress?: (msg: string) => void;
}

export interface VoteEntry {
  model: string;
  choice: string;
  reason: string;
}

export interface AgentDebateResult {
  discussionUrl?: string;
  votes: VoteEntry[];
  winner: string;
  summaryMarkdown: string;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

async function buildWorkspaceContext(workspacePath: string, topic: string): Promise<string> {
  const parts: string[] = [];

  try {
    const analysis = await analyzeCodebase(workspacePath);
    if (analysis.framework) parts.push(`- Framework: ${analysis.framework}`);
    if (analysis.primaryLanguage !== 'unknown') parts.push(`- Language: ${analysis.primaryLanguage}`);
    if (analysis.packageManager !== 'unknown') parts.push(`- Package Manager: ${analysis.packageManager}`);
    const deps = analysis.dependencies.backend
      .filter((d) => !d.startsWith('@types/') && !d.includes('test') && d.length < 30)
      .slice(0, 15);
    if (deps.length) parts.push(`- Key Deps: ${deps.join(', ')}`);
    if (analysis.structure.length) parts.push(`- Structure: ${analysis.structure.slice(0, 10).join(', ')}`);
  } catch {
    parts.push('Codebase analysis unavailable.');
  }

  let learnedBlock = '';
  try {
    const project = await container.projectService.getProjectByWorkspace(workspacePath);
    if (project) {
      const { contextBlock } = await buildPromptContext({
        workspacePath,
        projectId: project.project.id,
        taskTitle: topic,
        taskDescription: topic,
        maxKBEntries: 5,
        maxContextTokens: 2000,
      });
      learnedBlock = contextBlock;
    }
  } catch {
    // non-fatal
  }

  return [learnedBlock, '=== PROJECT CONTEXT ===', ...parts, '=== END PROJECT CONTEXT ==='].filter(Boolean).join('\n');
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Heuristic: detect follow-up questions the agent is asking the user.
 * Returns the question lines or empty array.
 */
function detectFollowUpQuestions(text: string): string[] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const qLines = lines.filter(
    (l) =>
      l.endsWith('?') &&
      !l.startsWith('//') &&
      !l.startsWith('*') &&
      l.length > 10,
  );
  if (qLines.length >= 2) return qLines;

  const markers = ['need more information', 'could you clarify', 'can you provide', 'please specify', 'what is your'];
  const lower = text.toLowerCase();
  if (markers.some((m) => lower.includes(m))) return qLines.length ? qLines : [text.trim()];

  return [];
}

function formatThreadForPrompt(comments: DiscussionCommentInfo[]): string {
  const parts: string[] = [];
  for (const c of comments) {
    parts.push(`[${c.author}]: ${c.body}`);
    for (const r of c.replies) {
      parts.push(`  ↳ [${r.author}]: ${r.body}`);
    }
  }
  return parts.join('\n\n');
}

// ── Expert Discussion ───────────────────────────────────────────────────────

export async function runExpertDiscussion(
  params: ExpertDiscussionParams,
): Promise<ExpertDiscussionResult> {
  const { topic, workspacePath, repo, skipPost } = params;

  logger.info('Running expert discussion', { topic: topic.substring(0, 80), repo });

  const context = await buildWorkspaceContext(workspacePath, topic);

  const prompt = `You are an expert on this workspace/platform. Answer the question using the project context below.
If you need more information from the user to give a good answer, clearly list your follow-up questions.

${context}

=== USER QUESTION ===
${topic}
=== END QUESTION ===

Answer concisely and accurately.`;

  const agentProcess = container.agentProcess;
  const responseText = await agentProcess.spawnAgentAndCollectResponse(prompt, workspacePath, {
    mode: 'ask',
    timeout: 300_000,
    model: config.model,
  });

  const summary = (responseText || '').trim();
  if (!summary) throw new Error('Agent returned empty response');

  const followUp = detectFollowUpQuestions(summary);
  if (followUp.length) {
    return { summary, followUpQuestions: followUp };
  }

  let discussionUrl: string | undefined;
  if (!skipPost) {
    try {
      const disc = await createDiscussion(
        repo,
        `Discuss: ${topic.substring(0, 120)}`,
        `**Topic:** ${topic}\n\n---\n\n${summary}`,
        config.discuss.githubCategory,
      );
      discussionUrl = disc.url;
    } catch (err) {
      logger.warn('Could not create GitHub Discussion', { error: (err as Error).message });
    }
  }

  return { summary, discussionUrl };
}

// ── Agent Debate ────────────────────────────────────────────────────────────

export async function runAgentDebate(params: AgentDebateParams): Promise<AgentDebateResult> {
  const {
    topic,
    workspacePath,
    repo,
    skipPost,
    onProgress = () => {},
  } = params;
  const maxModels = params.maxModels ?? config.discuss.maxModels;
  const maxReplies = params.maxReplies ?? config.discuss.maxReplies;
  const pool = params.modelPool?.length ? params.modelPool : config.discuss.modelPool;

  if (!pool.length) {
    throw new Error(
      'No models configured for agent debate. Set DISCUSS_MODEL_POOL env var (comma-separated) or pass --models-pool.',
    );
  }

  const selectedModels = shuffle(pool).slice(0, maxModels);
  onProgress(`Selected ${selectedModels.length} models: ${selectedModels.join(', ')}`);

  const context = await buildWorkspaceContext(workspacePath, topic);

  // Create discussion
  let discussion: DiscussionInfo | undefined;
  if (!skipPost) {
    try {
      logger.info('Discuss (agent): creating GitHub Discussion', { repo, category: config.discuss.githubCategory });
      discussion = await createDiscussion(
        repo,
        `Agent Debate: ${topic.substring(0, 100)}`,
        `**Topic:** ${topic}\n\n_This discussion is an automated multi-model debate. ${selectedModels.length} models will discuss and vote._\n\n---\n\n${context}`,
        config.discuss.githubCategory,
      );
      logger.info('Discuss (agent): discussion created', { url: discussion.url, number: discussion.number });
      onProgress(`Discussion created: ${discussion.url}`);
    } catch (err) {
      logger.error('Discuss (agent): failed to create discussion', { repo, error: (err as Error).message });
      throw err;
    }
  } else {
    logger.info('Discuss (agent): skipPost=true, no discussion created');
  }

  const agentProcess = container.agentProcess;
  const timeoutPerTurn = 6 * 60 * 1000;

  // Track comment IDs for reply-to-reply
  const modelCommentIds: Record<string, string[]> = {};
  for (const m of selectedModels) modelCommentIds[m] = [];

  // ── Debate rounds ──
  for (let round = 1; round <= maxReplies; round++) {
    onProgress(`Round ${round}/${maxReplies}`);

    let threadText = '';
    if (discussion) {
      const comments = await listDiscussionComments(repo, discussion.number);
      threadText = formatThreadForPrompt(comments);
    }

    for (const modelName of selectedModels) {
      const persona = `You are **${modelName}**. You are participating in a multi-model discussion.`;
      const previousContext = threadText
        ? `\nPrevious discussion:\n\n${threadText}\n\n---\n`
        : '';

      const replyInstruction = discussion
        ? `\nIf you want to reply to a specific participant's comment, start your response with:
REPLY_TO: <their name>
Then write your reply.

If you want to make a general comment, just write normally without the REPLY_TO prefix.`
        : '';

      const turnPrompt = `${persona}
${previousContext}
Project context:
${context}

Topic: ${topic}

Round ${round} of ${maxReplies}. Provide your perspective. Be concise but substantive.${replyInstruction}`;

      onProgress(`  ${modelName} thinking...`);
      const response = await agentProcess.spawnAgentAndCollectResponse(turnPrompt, workspacePath, {
        mode: 'ask',
        timeout: timeoutPerTurn,
        model: modelName,
      });

      const text = (response || '').trim();
      if (!text) continue;

      if (discussion) {
        const replyToMatch = text.match(/^REPLY_TO:\s*(.+)\n/);
        let targetCommentNodeId: string | undefined;

        if (replyToMatch) {
          const targetName = replyToMatch[1].trim();
          const ids = modelCommentIds[targetName];
          if (ids?.length) {
            targetCommentNodeId = ids[ids.length - 1];
          }
        }

        const bodyText = replyToMatch
          ? `**[${modelName}]**\n\n${text.replace(/^REPLY_TO:.*\n/, '').trim()}`
          : `**[${modelName}]**\n\n${text}`;

        try {
          let commentResult: { nodeId: string };
          if (targetCommentNodeId) {
            commentResult = await replyToDiscussionComment(discussion.nodeId, bodyText, targetCommentNodeId);
          } else {
            commentResult = await postDiscussionComment(discussion.nodeId, bodyText);
          }
          modelCommentIds[modelName].push(commentResult.nodeId);
          logger.info('Discuss (agent): round comment posted', { round, model: modelName });
        } catch (err) {
          logger.error('Discuss (agent): failed to post round comment', {
            round,
            model: modelName,
            error: (err as Error).message,
          });
          throw err;
        }
      }
    }
  }

  // ── Voting phase ──
  onProgress('Voting phase...');

  let finalThreadText = '';
  if (discussion) {
    const comments = await listDiscussionComments(repo, discussion.number);
    finalThreadText = formatThreadForPrompt(comments);
  }

  const votes: VoteEntry[] = [];

  for (const modelName of selectedModels) {
    const votePrompt = `You are **${modelName}**. The discussion is over. Review the full thread below and vote for the best approach/answer.

Discussion thread:
${finalThreadText}

Topic: ${topic}

Respond with ONLY a JSON object (no markdown fences, no extra text):
{"choice": "brief description of the approach you vote for", "reason": "why you chose this"}`;

    const voteResponse = await agentProcess.spawnAgentAndCollectResponse(votePrompt, workspacePath, {
      mode: 'ask',
      timeout: 3 * 60 * 1000,
      model: modelName,
    });

    const raw = (voteResponse || '').trim();
    try {
      const cleaned = raw.replace(/^```(?:json)?\n?/m, '').replace(/\n?```$/m, '').trim();
      const parsed = JSON.parse(cleaned) as { choice: string; reason: string };
      votes.push({ model: modelName, choice: parsed.choice, reason: parsed.reason });
    } catch {
      votes.push({ model: modelName, choice: raw.substring(0, 200), reason: 'Could not parse structured vote' });
    }
  }

  // Tally
  const tally: Record<string, string[]> = {};
  for (const v of votes) {
    const key = v.choice;
    if (!tally[key]) tally[key] = [];
    tally[key].push(v.model);
  }

  const sorted = Object.entries(tally).sort((a, b) => b[1].length - a[1].length);
  const winner = sorted[0]?.[0] ?? 'No consensus';

  const summaryLines = ['## Vote Results', ''];
  for (const [choice, models] of sorted) {
    summaryLines.push(`- **${choice}**: ${models.length} vote(s) (${models.join(', ')})`);
  }
  summaryLines.push('', `**Winner:** ${winner}`);
  summaryLines.push('', '### Individual Votes', '');
  for (const v of votes) {
    summaryLines.push(`- **${v.model}**: ${v.choice} — _${v.reason}_`);
  }

  const summaryMarkdown = summaryLines.join('\n');

  if (discussion) {
    try {
      logger.info('Discuss (agent): posting vote summary comment', { discussionNumber: discussion.number });
      await postDiscussionComment(discussion.nodeId, summaryMarkdown);
      logger.info('Discuss (agent): vote summary posted', { url: discussion.url });
      onProgress(`Vote summary posted to ${discussion.url}`);
    } catch (err) {
      logger.error('Discuss (agent): failed to post vote summary comment', {
        discussionNumber: discussion.number,
        error: (err as Error).message,
      });
      throw err;
    }
  } else {
    logger.info('Discuss (agent): no discussion, vote summary not posted (--no-post or create failed)');
  }

  return {
    discussionUrl: discussion?.url,
    votes,
    winner,
    summaryMarkdown,
  };
}
