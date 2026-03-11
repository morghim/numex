/**
 * Tests for config validation
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { config } from '../index.js';
import { validateConfig, assertConfigValid } from '../validate.js';

describe('validateConfig', () => {
  it('returns valid when required config is present', () => {
    const result = validateConfig();
    expect(result).toHaveProperty('valid');
    expect(result).toHaveProperty('errors');
    expect(result).toHaveProperty('warnings');
    expect(Array.isArray(result.errors)).toBe(true);
    expect(Array.isArray(result.warnings)).toBe(true);
  });

  it('valid is false when errors length > 0', () => {
    const origWorkspace = config.workspacePath;
    (config as { workspacePath: string }).workspacePath = '';
    try {
      const result = validateConfig();
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('WORKSPACE_PATH'))).toBe(true);
    } finally {
      (config as { workspacePath: string }).workspacePath = origWorkspace;
    }
  });

  it('adds port error when port is invalid', () => {
    const origPort = config.port;
    (config as { port: number }).port = Number.NaN;
    try {
      const result = validateConfig();
      expect(result.errors.some((e) => e.includes('PORT'))).toBe(true);
    } finally {
      (config as { port: number }).port = origPort;
    }
  });

  it('adds API_PORT error when apiPort is invalid', () => {
    const orig = config.apiPort;
    (config as { apiPort: number }).apiPort = 0;
    try {
      const result = validateConfig();
      expect(result.errors.some((e) => e.includes('API_PORT') || e.includes('1–65535'))).toBe(true);
    } finally {
        (config as { apiPort: number }).apiPort = orig;
    }
  });
});

describe('assertConfigValid', () => {
  let loggerWarn: ReturnType<typeof vi.spyOn>;
  let loggerError: ReturnType<typeof vi.spyOn>;
  let loggerInfo: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    const logger = (await import('../../utils/logger.js')).logger;
    loggerWarn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    loggerError = vi.spyOn(logger, 'error').mockImplementation(() => {});
    loggerInfo = vi.spyOn(logger, 'info').mockImplementation(() => {});
  });

  afterEach(() => {
    loggerWarn?.mockRestore();
    loggerError?.mockRestore();
    loggerInfo?.mockRestore();
  });

  it('throws when validation has errors', () => {
    const orig = config.workspacePath;
    (config as { workspacePath: string }).workspacePath = '';
    try {
      expect(() => assertConfigValid()).toThrow(/Configuration is invalid/);
      expect(loggerError).toHaveBeenCalled();
    } finally {
      (config as { workspacePath: string }).workspacePath = orig;
    }
  });

  it('logs success when valid', () => {
    assertConfigValid();
    expect(loggerInfo).toHaveBeenCalledWith('✅ Configuration validated successfully');
  });
});
