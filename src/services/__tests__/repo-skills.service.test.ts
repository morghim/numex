/**
 * Unit tests for repo-skills.service (GitHub URL normalization).
 */

import { describe, it, expect } from 'vitest';
import { parseGitHubRepoInput } from '../repo-skills.service.js';

describe('parseGitHubRepoInput', () => {
  it('accepts owner/repo', () => {
    expect(parseGitHubRepoInput('vercel-labs/agent-skills')).toEqual({
      ownerRepo: 'vercel-labs/agent-skills',
      branch: undefined,
    });
  });

  it('strips https://github.com/ and .git', () => {
    expect(parseGitHubRepoInput('https://github.com/vercel-labs/agent-skills.git')).toEqual({
      ownerRepo: 'vercel-labs/agent-skills',
      branch: undefined,
    });
  });

  it('extracts owner/repo and branch from /tree/main URL', () => {
    expect(
      parseGitHubRepoInput('https://github.com/vercel-labs/agent-skills/tree/main')
    ).toEqual({
      ownerRepo: 'vercel-labs/agent-skills',
      branch: 'main',
    });
  });

  it('extracts branch from /tree/<branch>', () => {
    expect(
      parseGitHubRepoInput('https://github.com/owner/repo/tree/develop')
    ).toEqual({
      ownerRepo: 'owner/repo',
      branch: 'develop',
    });
  });

  it('extracts owner/repo and branch from /blob/<branch>', () => {
    expect(parseGitHubRepoInput('https://github.com/owner/repo/blob/main/README.md')).toEqual({
      ownerRepo: 'owner/repo',
      branch: 'main',
    });
  });

  it('handles trailing slashes', () => {
    expect(parseGitHubRepoInput('https://github.com/vercel-labs/agent-skills/')).toEqual({
      ownerRepo: 'vercel-labs/agent-skills',
      branch: undefined,
    });
  });
});
