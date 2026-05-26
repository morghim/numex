/**
 * GitHub Discussions helpers via `gh api graphql`.
 * Provides create, comment, and reply-to-reply operations using GraphQL mutations.
 */

import { logger } from '../../utils/logger.js';
import { execCommand, escapeShell } from '../../utils/shell.js';
import { withTempFile } from '../../utils/temp-file.js';

export interface DiscussionInfo {
  number: number;
  nodeId: string;
  url: string;
}

export interface DiscussionCommentInfo {
  nodeId: string;
  body: string;
  author: string;
  replies: Array<{ nodeId: string; body: string; author: string }>;
}

// ── Internal GraphQL helpers ────────────────────────────────────────────────

async function ghGraphQL<T = unknown>(query: string, variables?: Record<string, string>): Promise<T> {
  const varArgs = variables
    ? Object.entries(variables).map(([k, v]) => `-f ${escapeShell(`${k}=${v}`)}`).join(' ')
    : '';
  const cmd = `gh api graphql -f query=${escapeShell(query)} ${varArgs}`;
  const result = await execCommand(cmd);
  const parsed = JSON.parse(result.stdout.trim());
  if (parsed.errors?.length) {
    throw new Error(`GraphQL error: ${parsed.errors.map((e: { message: string }) => e.message).join('; ')}`);
  }
  return parsed.data as T;
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Get the GraphQL node ID for a repository.
 */
export async function getRepositoryId(repo: string): Promise<string> {
  const [owner, name] = repo.split('/');
  const data = await ghGraphQL<{ repository: { id: string } }>(`
    query {
      repository(owner: "${owner}", name: "${name}") { id }
    }
  `);
  return data.repository.id;
}

/**
 * Get the node ID for a discussion category by name.
 */
export async function getDiscussionCategoryId(repo: string, categoryName: string): Promise<string> {
  const [owner, name] = repo.split('/');
  const data = await ghGraphQL<{
    repository: {
      discussionCategories: { nodes: Array<{ id: string; name: string }> };
    };
  }>(`
    query {
      repository(owner: "${owner}", name: "${name}") {
        discussionCategories(first: 25) {
          nodes { id name }
        }
      }
    }
  `);
  const cat = data.repository.discussionCategories.nodes.find(
    (c) => c.name.toLowerCase() === categoryName.toLowerCase(),
  );
  if (!cat) {
    const available = data.repository.discussionCategories.nodes.map((c) => c.name).join(', ');
    throw new Error(`Discussion category "${categoryName}" not found. Available: ${available}`);
  }
  return cat.id;
}

/**
 * Get the GraphQL node ID for an existing discussion by number.
 */
export async function getDiscussionNodeId(repo: string, number: number): Promise<string> {
  const [owner, name] = repo.split('/');
  const data = await ghGraphQL<{ repository: { discussion: { id: string } } }>(`
    query {
      repository(owner: "${owner}", name: "${name}") {
        discussion(number: ${number}) { id }
      }
    }
  `);
  return data.repository.discussion.id;
}

/**
 * Create a new GitHub Discussion. Returns number, node ID, and URL.
 * Sends body via JSON payload so the actual content is posted (not a file path).
 */
export async function createDiscussion(
  repo: string,
  title: string,
  body: string,
  categoryName: string,
): Promise<DiscussionInfo> {
  const [repoId, categoryId] = await Promise.all([
    getRepositoryId(repo),
    getDiscussionCategoryId(repo, categoryName),
  ]);

  const mutation = `
    mutation($body: String!, $title: String!) {
      createDiscussion(input: {
        repositoryId: "${repoId}"
        categoryId: "${categoryId}"
        title: $title
        body: $body
      }) {
        discussion { number id url }
      }
    }
  `;
  const payload = { query: mutation.trim(), variables: { body, title } };
  const tmp = await withTempFile(JSON.stringify(payload), 'gh-graphql-request');
  try {
    const result = await execCommand(`gh api graphql --input ${escapeShell(tmp.filePath)}`);
    const parsed = JSON.parse(result.stdout.trim());
    if (parsed.errors?.length) {
      throw new Error(`GraphQL error: ${parsed.errors.map((e: { message: string }) => e.message).join('; ')}`);
    }
    const disc = parsed.data.createDiscussion.discussion;
    logger.info(`Created discussion #${disc.number}: ${disc.url}`);
    return { number: disc.number, nodeId: disc.id, url: disc.url };
  } finally {
    await tmp.cleanup();
  }
}

/**
 * List all top-level comments (and their replies) on a discussion.
 */
export async function listDiscussionComments(
  repo: string,
  discussionNumber: number,
): Promise<DiscussionCommentInfo[]> {
  const [owner, name] = repo.split('/');
  const data = await ghGraphQL<{
    repository: {
      discussion: {
        comments: {
          nodes: Array<{
            id: string;
            body: string;
            author: { login: string } | null;
            replies: {
              nodes: Array<{
                id: string;
                body: string;
                author: { login: string } | null;
              }>;
            };
          }>;
        };
      };
    };
  }>(`
    query {
      repository(owner: "${owner}", name: "${name}") {
        discussion(number: ${discussionNumber}) {
          comments(first: 100) {
            nodes {
              id
              body
              author { login }
              replies(first: 100) {
                nodes {
                  id
                  body
                  author { login }
                }
              }
            }
          }
        }
      }
    }
  `);
  return data.repository.discussion.comments.nodes.map((c) => ({
    nodeId: c.id,
    body: c.body,
    author: c.author?.login ?? 'unknown',
    replies: c.replies.nodes.map((r) => ({
      nodeId: r.id,
      body: r.body,
      author: r.author?.login ?? 'unknown',
    })),
  }));
}

/**
 * Post a top-level comment on a discussion. Returns the new comment's node ID.
 * Sends body via JSON payload so the actual content is posted (not a file path).
 */
export async function postDiscussionComment(
  discussionNodeId: string,
  body: string,
): Promise<{ nodeId: string }> {
  const mutation = `
    mutation($body: String!) {
      addDiscussionComment(input: {
        discussionId: "${discussionNodeId}"
        body: $body
      }) {
        comment { id }
      }
    }
  `;
  const payload = { query: mutation.trim(), variables: { body } };
  const tmp = await withTempFile(JSON.stringify(payload), 'gh-graphql-request');
  try {
    const result = await execCommand(`gh api graphql --input ${escapeShell(tmp.filePath)}`);
    const parsed = JSON.parse(result.stdout.trim());
    if (parsed.errors?.length) {
      throw new Error(`GraphQL error: ${parsed.errors.map((e: { message: string }) => e.message).join('; ')}`);
    }
    return { nodeId: parsed.data.addDiscussionComment.comment.id };
  } finally {
    await tmp.cleanup();
  }
}

/**
 * Reply to a specific comment on a discussion (threaded reply).
 * Returns the new reply's node ID.
 * Sends body via JSON payload so the actual content is posted (not a file path).
 */
export async function replyToDiscussionComment(
  discussionNodeId: string,
  body: string,
  replyToNodeId: string,
): Promise<{ nodeId: string }> {
  const mutation = `
    mutation($body: String!) {
      addDiscussionComment(input: {
        discussionId: "${discussionNodeId}"
        body: $body
        replyToId: "${replyToNodeId}"
      }) {
        comment { id }
      }
    }
  `;
  const payload = { query: mutation.trim(), variables: { body } };
  const tmp = await withTempFile(JSON.stringify(payload), 'gh-graphql-request');
  try {
    const result = await execCommand(`gh api graphql --input ${escapeShell(tmp.filePath)}`);
    const parsed = JSON.parse(result.stdout.trim());
    if (parsed.errors?.length) {
      throw new Error(`GraphQL error: ${parsed.errors.map((e: { message: string }) => e.message).join('; ')}`);
    }
    return { nodeId: parsed.data.addDiscussionComment.comment.id };
  } finally {
    await tmp.cleanup();
  }
}
