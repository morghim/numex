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
  });

  describe('getShareConfig', () => {
    it('returns undefined or boolean', () => {
      const out = getShareConfig();
      expect(out === undefined || out === true || out === false).toBe(true);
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
  });
});
