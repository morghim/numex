/**
 * Tests for config (getModelConfig, getShareConfig)
 */

import { describe, it, expect, vi } from 'vitest';
import { getModelConfig, getShareConfig, config } from '../index.js';

describe('config', () => {
  describe('getModelConfig', () => {
    it('throws when model has no slash (e.g. default "auto")', () => {
      expect(() => getModelConfig()).toThrow(/Invalid model|Model configuration/);
    });

    it('returns providerID and modelID when model is valid provider/model', () => {
      const orig = config.model;
      try {
        (config as { model: string }).model = 'openai/gpt-4';
        const out = getModelConfig();
        expect(out).toEqual({ providerID: 'openai', modelID: 'gpt-4' });
      } finally {
        (config as { model: string }).model = orig;
      }
    });

    it('throws when model has empty provider or model part', () => {
      const orig = config.model;
      try {
        (config as { model: string }).model = 'provider-only';
        expect(() => getModelConfig()).toThrow(/Invalid model.*provider-only/);
        (config as { model: string }).model = '/model-only';
        expect(() => getModelConfig()).toThrow(/Invalid model/);
      } finally {
        (config as { model: string }).model = orig;
      }
    });

    it('throws when model is empty (redundant safety check)', () => {
      const orig = config.model;
      try {
        (config as { model: string }).model = '';
        expect(() => getModelConfig()).toThrow(/Model configuration is not set/);
      } finally {
        (config as { model: string }).model = orig;
      }
    });
  });

  describe('getShareConfig', () => {
    it('returns undefined or boolean', () => {
      const out = getShareConfig();
      expect(out === undefined || out === true || out === false).toBe(true);
    });

    it('returns true when share is "true"', () => {
      const orig = config.share;
      try {
        (config as { share: string }).share = 'true';
        expect(getShareConfig()).toBe(true);
      } finally {
        (config as { share: string }).share = orig;
      }
    });

    it('returns false when share is "false"', () => {
      const orig = config.share;
      try {
        (config as { share: string }).share = 'false';
        expect(getShareConfig()).toBe(false);
      } finally {
        (config as { share: string }).share = orig;
      }
    });

    it('throws when share is invalid', () => {
      const orig = config.share;
      try {
        (config as { share: string }).share = 'invalid';
        expect(() => getShareConfig()).toThrow(/Invalid share value.*invalid/);
      } finally {
        (config as { share: string }).share = orig;
      }
    });
  });

  describe('config object', () => {
    it('has required keys', () => {
      expect(config.port).toBeDefined();
      expect(config.workspacePath).toBeDefined();
      expect(config.model).toBeDefined();
      expect(config.discuss).toBeDefined();
      expect(config.promptTokenBudget).toBeDefined();
    });

    it('getModelConfig handles model with multiple slashes (provider/model/sub)', () => {
      const orig = (config as { model: string }).model;
      try {
        (config as { model: string }).model = 'openai/gpt-4/nano';
        const out = getModelConfig();
        expect(out.providerID).toBe('openai');
        expect(out.modelID).toBe('gpt-4/nano');
      } finally {
        (config as { model: string }).model = orig;
      }
    });

    it('config.workspacesDir uses DOCKER_CONTAINER when set', async () => {
      const orig = process.env.DOCKER_CONTAINER;
      const origWorkspaces = process.env.WORKSPACES_DIR;
      process.env.DOCKER_CONTAINER = '1';
      delete process.env.WORKSPACES_DIR;
      vi.resetModules();
      const { config: fresh } = await import('../index.js');
      try {
        expect(fresh.workspacesDir).toBe('/workspaces');
      } finally {
        process.env.DOCKER_CONTAINER = orig;
        process.env.WORKSPACES_DIR = origWorkspaces;
        vi.resetModules();
      }
    });

    it('config.shareUrl uses development URL when NODE_ENV is development', async () => {
      const orig = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      vi.resetModules();
      const { config: fresh } = await import('../index.js');
      try {
        expect(fresh.shareUrl).toBe('https://dev.opencode.ai');
      } finally {
        process.env.NODE_ENV = orig;
        vi.resetModules();
      }
    });

    it('config.shareUrl uses production URL when NODE_ENV is not development', async () => {
      const orig = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      delete process.env.SHARE_URL;
      vi.resetModules();
      const { config: fresh } = await import('../index.js');
      try {
        expect(fresh.shareUrl).toBe('https://opencode.ai');
      } finally {
        process.env.NODE_ENV = orig;
        vi.resetModules();
      }
    });

    it('config.createGitHubIssuesFromPlan reflects env true/false/undefined', async () => {
      const key = 'CREATE_GITHUB_ISSUES_FROM_PLAN';
      const orig = process.env[key];
      vi.resetModules();
      process.env[key] = 'true';
      const { config: cTrue } = await import('../index.js');
      expect(cTrue.createGitHubIssuesFromPlan).toBe(true);
      vi.resetModules();
      process.env[key] = 'false';
      const { config: cFalse } = await import('../index.js');
      expect(cFalse.createGitHubIssuesFromPlan).toBe(false);
      vi.resetModules();
      delete process.env[key];
      const { config: cUndef } = await import('../index.js');
      expect(cUndef.createGitHubIssuesFromPlan).toBeUndefined();
      process.env[key] = orig;
      vi.resetModules();
    });

    it('config.planValidationSkipIfTimeout reflects env', async () => {
      const key = 'PLAN_VALIDATION_SKIP_IF_TIMEOUT';
      const orig = process.env[key];
      vi.resetModules();
      process.env[key] = 'approve';
      const { config: cApprove } = await import('../index.js');
      expect(cApprove.planValidationSkipIfTimeout).toBe('approve');
      vi.resetModules();
      process.env[key] = 'reject';
      const { config: cReject } = await import('../index.js');
      expect(cReject.planValidationSkipIfTimeout).toBe('reject');
      process.env[key] = orig;
      vi.resetModules();
    });

    it('config.enableDiscussionQa is true when env not false', async () => {
      const key = 'ENABLE_DISCUSSION_QA';
      const orig = process.env[key];
      vi.resetModules();
      delete process.env[key];
      const { config: c1 } = await import('../index.js');
      expect(c1.enableDiscussionQa).toBe(true);
      vi.resetModules();
      process.env[key] = 'false';
      const { config: c2 } = await import('../index.js');
      expect(c2.enableDiscussionQa).toBe(false);
      process.env[key] = orig;
      vi.resetModules();
    });

    it('config.githubReviewToken falls back to GITHUB_TOKEN then TOKEN', async () => {
      const g = 'GITHUB_TOKEN';
      const r = 'GITHUB_REVIEW_TOKEN';
      const t = 'TOKEN';
      const origG = process.env[g];
      const origR = process.env[r];
      const origT = process.env[t];
      vi.resetModules();
      process.env[g] = 'main-token';
      delete process.env[r];
      delete process.env[t];
      const { config: c1 } = await import('../index.js');
      expect(c1.githubReviewToken).toBe('main-token');
      vi.resetModules();
      process.env[r] = 'review-token';
      const { config: c2 } = await import('../index.js');
      expect(c2.githubReviewToken).toBe('review-token');
      process.env[g] = origG;
      process.env[r] = origR;
      process.env[t] = origT;
      vi.resetModules();
    });
  });
});
