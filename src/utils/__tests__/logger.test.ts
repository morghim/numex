/**
 * Tests for logger (log.* convenience methods and logger usage)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { logger, log } from '../logger.js';

describe('logger', () => {
  beforeEach(() => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    vi.spyOn(logger, 'warn').mockImplementation(() => {});
    vi.spyOn(logger, 'info').mockImplementation(() => {});
    vi.spyOn(logger, 'http').mockImplementation(() => {});
    vi.spyOn(logger, 'verbose').mockImplementation(() => {});
    vi.spyOn(logger, 'debug').mockImplementation(() => {});
    vi.spyOn(logger, 'silly').mockImplementation(() => {});
  });

  it('log.error delegates to logger', () => {
    log.error('error message', { key: 'value' });
    expect(logger.error).toHaveBeenCalledWith('error message', { key: 'value' });
  });

  it('log.warn delegates to logger', () => {
    log.warn('warn message');
    expect(logger.warn).toHaveBeenCalledWith('warn message');
  });

  it('log.info delegates to logger', () => {
    log.info('info message');
    expect(logger.info).toHaveBeenCalledWith('info message');
  });

  it('log.http delegates to logger', () => {
    log.http('http message');
    expect(logger.http).toHaveBeenCalledWith('http message');
  });

  it('log.verbose delegates to logger', () => {
    log.verbose('verbose message');
    expect(logger.verbose).toHaveBeenCalledWith('verbose message');
  });

  it('log.debug delegates to logger', () => {
    log.debug('debug message');
    expect(logger.debug).toHaveBeenCalledWith('debug message');
  });

  it('log.silly delegates to logger', () => {
    log.silly('silly message');
    expect(logger.silly).toHaveBeenCalledWith('silly message');
  });
});
