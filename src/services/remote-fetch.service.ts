/**
 * Remote Fetch Service
 * Fetches skill or rule content from URL or GitHub (owner/repo[/path]).
 * Used by skill add and cursur rule add CLI.
 */

import fetch from 'node-fetch';
import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';

const DEFAULT_MAX_BYTES = 512 * 1024; // 512 KB
const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com';

export interface RemoteFetchResult {
  content: string;
  inferredName: string;
  sourceUrl: string;
}

/**
 * Resolve source to a fetchable URL.
 * - If source is a full URL (http/https/file), return as-is.
 * - If source matches owner/repo or owner/repo/path, build raw GitHub URL.
 *   defaultPath is used when no path is given (e.g. SKILL.md for skills, rule.mdc for rules).
 */
export function resolveSourceToUrl(
  source: string,
  defaultBranch = 'HEAD',
  defaultPath = 'SKILL.md'
): string {
  const trimmed = source.trim();
  if (/^(https?|file):\/\//i.test(trimmed)) {
    return trimmed;
  }
  const withBranch = trimmed.match(/^([^/@]+)\/([^/@]+)@([^/]+)(?:\/(.*))?$/);
  if (withBranch) {
    const [, owner, repo, branch, pathPart] = withBranch;
    const pathSegment = pathPart && pathPart.trim() ? pathPart.trim() : defaultPath;
    return `${GITHUB_RAW_BASE}/${owner}/${repo}/${branch}/${pathSegment}`;
  }
  const noBranch = trimmed.match(/^([^/]+)\/([^/]+)(?:\/(.*))?$/);
  if (noBranch) {
    const [, owner, repo, pathPart] = noBranch;
    const pathSegment = pathPart && pathPart.trim() ? pathPart.trim() : defaultPath;
    return `${GITHUB_RAW_BASE}/${owner}/${repo}/${defaultBranch}/${pathSegment}`;
  }
  throw new Error(`Invalid source: "${source}". Use a URL, file URL, owner/repo, or owner/repo/path`);
}

/**
 * Infer a short name from URL or content.
 * - From URL: last path segment, strip .md / .mdc
 * - From content: first # heading line
 */
export function inferNameFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const segments = u.pathname.replace(/^\/+/, '').split('/').filter(Boolean);
    const last = segments[segments.length - 1] || 'unknown';
    const withoutExt = last.replace(/\.(md|mdc)$/i, '');
    let decoded = withoutExt;
    try {
      decoded = decodeURIComponent(withoutExt);
    } catch {
      // leave as-is if invalid encoding
    }
    return decoded.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'unknown';
  } catch {
    return 'unknown';
  }
}

export function inferNameFromContent(content: string, fallback: string): string {
  const firstLine = content.split('\n').find((l) => l.startsWith('# '));
  if (firstLine) {
    const name = firstLine.slice(2).trim();
    return name.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80) || fallback;
  }
  return fallback;
}

/**
 * Fetch remote content with size limit.
 */
export async function fetchRemoteContent(
  source: string,
  options: { maxBytes?: number; defaultBranch?: string; defaultPath?: string } = {}
): Promise<RemoteFetchResult> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const defaultBranch = options.defaultBranch ?? 'HEAD';
  const defaultPath = options.defaultPath ?? 'SKILL.md';
  const sourceUrl = resolveSourceToUrl(source, defaultBranch, defaultPath);

  if (sourceUrl.startsWith('file://')) {
    const content = await readFile(fileURLToPath(sourceUrl), 'utf-8');
    const bytes = Buffer.byteLength(content, 'utf-8');
    if (bytes > maxBytes) {
      throw new Error('Content too large (' + bytes + ' bytes). Max allowed: ' + maxBytes + ' bytes.');
    }
    const trimmed = content.trim();
    if (trimmed.length === 0) {
      throw new Error('Fetched content is empty or whitespace-only. Refusing to add.');
    }
    const urlName = inferNameFromUrl(sourceUrl);
    const inferredName = inferNameFromContent(content, urlName);
    return { content, inferredName, sourceUrl };
  }

  const response = await fetch(sourceUrl, {
    redirect: 'follow',
    headers: { Accept: 'text/plain,text/markdown,*/*' },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch ${sourceUrl}: ${response.status} ${response.statusText}`);
  }

  const contentLength = response.headers.get('content-length');
  if (contentLength && parseInt(contentLength, 10) > maxBytes) {
    throw new Error(`Content too large (${contentLength} bytes). Max allowed: ${maxBytes} bytes.`);
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength > maxBytes) {
    throw new Error(`Content too large (${arrayBuffer.byteLength} bytes). Max allowed: ${maxBytes} bytes.`);
  }

  const content = Buffer.from(arrayBuffer).toString('utf-8');
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    throw new Error('Fetched content is empty or whitespace-only. Refusing to add.');
  }
  const urlName = inferNameFromUrl(sourceUrl);
  const inferredName = inferNameFromContent(content, urlName);

  return { content, inferredName, sourceUrl };
}

/**
 * Parse rule content for preview summary (frontmatter description).
 * Used by cursur rule add.
 */
export function parseRuleSummaryForPreview(content: string): { description?: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const frontStr = match[1];
  for (const line of frontStr.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('description:')) {
      const value = trimmed.slice('description:'.length).trim();
      const unquoted =
        (value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))
          ? value.slice(1, -1)
          : value;
      return { description: unquoted };
    }
  }
  return {};
}
