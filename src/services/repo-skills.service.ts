/**
 * Discover skills from a GitHub repo by cloning to a temp dir and scanning for SKILL.md files.
 * Used by `skill add-repo` CLI.
 */

import { execSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import { glob } from 'glob';
import { skillService } from './skill.service.js';

export interface RepoSkillEntry {
  relativePath: string;
  content: string;
  name: string;
  description: string;
}

/**
 * Normalize GitHub repo input to owner/repo and optional branch.
 * Accepts: "owner/repo", "https://github.com/owner/repo", "https://github.com/owner/repo/tree/main"
 */
export function parseGitHubRepoInput(input: string): { ownerRepo: string; branch?: string } {
  let s = input.replace(/^https:\/\/github\.com\/?/i, '').replace(/\.git$/i, '').trim();
  let branch: string | undefined;
  const treeMatch = s.match(/^([^/]+\/[^/]+)\/tree\/([^/]+)/i);
  if (treeMatch) {
    s = treeMatch[1];
    branch = treeMatch[2];
  } else {
    const blobMatch = s.match(/^([^/]+\/[^/]+)\/blob\/([^/]+)/i);
    if (blobMatch) {
      s = blobMatch[1];
      branch = blobMatch[2];
    }
  }
  const parts = s.split('/').filter(Boolean);
  const ownerRepo = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : s;
  return { ownerRepo, branch };
}

/**
 * Clone repo (owner/repo or full URL) to a temp dir, find all SKILL.md files,
 * read and parse each, return name/description/content. Temp dir is removed after read.
 * @param ownerRepo - "owner/repo", "https://github.com/owner/repo", or "https://github.com/owner/repo/tree/main"
 * @param options.branch - branch/tag (default: main, or from URL /tree/ or /blob/)
 * @returns list of skills found; temp dir is deleted before return
 */
export async function discoverSkillsFromRepo(
  ownerRepo: string,
  options: { branch?: string } = {}
): Promise<RepoSkillEntry[]> {
  const parsed = parseGitHubRepoInput(ownerRepo);
  const branch = options.branch ?? parsed.branch ?? 'main';
  const repoUrl = `https://github.com/${parsed.ownerRepo}.git`;

  const tempDir = mkdtempSync(path.join(tmpdir(), 'repo-skills-'));
  try {
    execSync(`git clone --depth 1 --branch "${branch}" "${repoUrl}" "${tempDir}"`, {
      stdio: 'pipe',
      encoding: 'utf-8',
    });
  } catch (err) {
    rmSync(tempDir, { recursive: true, force: true });
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to clone ${parsed.ownerRepo} (${repoUrl}): ${msg}`);
  }

  const skillPattern = path.join(tempDir, '**', 'SKILL.md');
  const files: string[] = await glob(skillPattern, {
    ignore: ['**/node_modules/**', '**/.git/**'],
  });

  const entries: RepoSkillEntry[] = [];
  for (const filePath of files) {
    if (!existsSync(filePath)) continue;
    let content: string;
    try {
      content = readFileSync(filePath, 'utf-8');
    } catch {
      continue;
    }
    const parsed = skillService.parseSkillContent(content, filePath);
    const relativePath = path.relative(tempDir, filePath);
    const name = parsed?.name?.trim() || path.basename(path.dirname(filePath)) || 'unknown';
    const description = parsed?.description?.trim() ?? '(no description)';
    entries.push({ relativePath, content, name, description });
  }

  rmSync(tempDir, { recursive: true, force: true });
  return entries;
}
