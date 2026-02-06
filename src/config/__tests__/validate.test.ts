/**
 * Tests for config validation
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock logger to avoid side effects
vi.mock('../../utils/logger.js', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

// We need to mock config before importing validate
vi.mock('../index.js', () => ({
  config: {
    port: 8081,
    apiPort: 3001,
    workspacePath: '/home/github/workspace',
    githubToken: 'test-token',
    githubWebhookSecret: 'test-secret',
    githubReviewToken: 'test-review-token',
    agentCmd: '/usr/local/bin/agent',
    workspacesDir: '/workspaces',
    snapshotsDir: '/snapshots',
    sessionsFile: '/sessions.json',
    opencodeHost: '127.0.0.1',
    opencodePort: 4096,
    model: 'auto',
    agent: undefined,
    share: undefined,
    shareUrl: 'https://opencode.ai',
  },
}));

import { validateConfig, assertConfigValid } from '../validate.js';
import { config } from '../index.js';

describe('validateConfig', () => {
  it('should pass with valid config', () => {
    const result = validateConfig();
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should warn when TOKEN is missing', () => {
    (config as Record<string, unknown>).githubToken = undefined;
    const result = validateConfig();
    expect(result.warnings.some(w => w.includes('TOKEN'))).toBe(true);
    (config as Record<string, unknown>).githubToken = 'test-token';
  });

  it('should warn when GITHUB_WEBHOOK_SECRET is missing', () => {
    (config as Record<string, unknown>).githubWebhookSecret = undefined;
    const result = validateConfig();
    expect(result.warnings.some(w => w.includes('GITHUB_WEBHOOK_SECRET'))).toBe(true);
    (config as Record<string, unknown>).githubWebhookSecret = 'test-secret';
  });

  it('should error on invalid port', () => {
    (config as Record<string, unknown>).port = NaN;
    const result = validateConfig();
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('PORT'))).toBe(true);
    (config as Record<string, unknown>).port = 8081;
  });

  it('should error on port out of range', () => {
    (config as Record<string, unknown>).port = 99999;
    const result = validateConfig();
    expect(result.valid).toBe(false);
    (config as Record<string, unknown>).port = 8081;
  });

  it('should error on invalid API port', () => {
    (config as Record<string, unknown>).apiPort = 0;
    const result = validateConfig();
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('API_PORT'))).toBe(true);
    (config as Record<string, unknown>).apiPort = 3001;
  });

  it('should error when workspacePath is empty', () => {
    (config as Record<string, unknown>).workspacePath = '';
    const result = validateConfig();
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('WORKSPACE_PATH'))).toBe(true);
    (config as Record<string, unknown>).workspacePath = '/home/github/workspace';
  });
});

describe('assertConfigValid', () => {
  it('should not throw with valid config', () => {
    expect(() => assertConfigValid()).not.toThrow();
  });

  it('should throw with invalid config', () => {
    (config as Record<string, unknown>).port = NaN;
    expect(() => assertConfigValid()).toThrow('Configuration is invalid');
    (config as Record<string, unknown>).port = 8081;
  });
});
