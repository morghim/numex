/**
 * Tests for GitHub common helpers (buildGitRemoteUrl)
 */
import { describe, it, expect } from 'vitest';
import { buildGitRemoteUrl } from '../common.js';

describe('github/common', () => {
  describe('buildGitRemoteUrl', () => {
    it('returns URL with token when token is non-empty', () => {
      expect(buildGitRemoteUrl('owner/repo', 'ghp_abc')).toBe('https://ghp_abc@github.com/owner/repo.git');
      expect(buildGitRemoteUrl('org/proj', 'token')).toBe('https://token@github.com/org/proj.git');
    });

    it('trims token before using', () => {
      expect(buildGitRemoteUrl('owner/repo', '  ghp_xyz  ')).toBe('https://ghp_xyz@github.com/owner/repo.git');
    });

    it('returns URL without token when token is null or undefined', () => {
      expect(buildGitRemoteUrl('owner/repo', null)).toBe('https://github.com/owner/repo.git');
      expect(buildGitRemoteUrl('owner/repo', undefined)).toBe('https://github.com/owner/repo.git');
    });

    it('returns URL without token when token is empty or whitespace', () => {
      expect(buildGitRemoteUrl('owner/repo', '')).toBe('https://github.com/owner/repo.git');
      expect(buildGitRemoteUrl('owner/repo', '   ')).toBe('https://github.com/owner/repo.git');
    });
  });
});
