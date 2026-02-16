/**
 * PR lookup helpers
 */

import { logger } from '../../utils/logger.js';
import { execCommand } from '../../utils/shell.js';
import type { PullRequestInfo, PullRequestDetails } from './common.js';

export async function getExistingPR(repo: string, issueNum: number): Promise<PullRequestInfo | null> {
  try {
    const cmd = `gh pr list --repo ${repo} --search "issue:${issueNum}" --json number,url,title --limit 1`;
    const result = await execCommand(cmd);
    const prs = JSON.parse(result.stdout);

    if (prs && prs.length > 0) {
      return {
        number: prs[0].number,
        url: prs[0].url,
        title: prs[0].title,
      };
    }
    return null;
  } catch (e: unknown) {
    logger.warn(`⚠️ Could not check for existing PR: ${(e as Error).message}`);
    return null;
  }
}

export async function getPullRequestDetails(repo: string, prNumber: number): Promise<PullRequestDetails | null> {
  try {
    const cmd = `gh pr view ${prNumber} --repo ${repo} --json number,url,title,headRefName,baseRefName`;
    const result = await execCommand(cmd);
    const pr = JSON.parse(result.stdout || '{}');
    if (!pr?.number || !pr?.url || !pr?.title || !pr?.headRefName) return null;
    return {
      number: Number(pr.number),
      url: String(pr.url),
      title: String(pr.title),
      headRefName: String(pr.headRefName),
      baseRefName: pr.baseRefName ? String(pr.baseRefName) : undefined,
    };
  } catch (e: unknown) {
    logger.warn(`⚠️ Could not get PR details: ${(e as Error).message}`);
    return null;
  }
}

export async function getExistingPRDetailsByIssue(
  repo: string,
  issueNum: number,
  getDetails: (repo: string, prNumber: number) => Promise<PullRequestDetails | null>
): Promise<PullRequestDetails | null> {
  try {
    const cmd = `gh pr list --repo ${repo} --search "issue:${issueNum}" --json number --limit 1`;
    const result = await execCommand(cmd);
    const prs = JSON.parse(result.stdout || '[]');
    const prNumber = Array.isArray(prs) && prs[0]?.number ? Number(prs[0].number) : null;
    if (!prNumber) return null;
    return await getDetails(repo, prNumber);
  } catch (e: unknown) {
    logger.warn(`⚠️ Could not check for existing PR details: ${(e as Error).message}`);
    return null;
  }
}
