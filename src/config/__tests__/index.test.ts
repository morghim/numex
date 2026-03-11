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
  });
});
