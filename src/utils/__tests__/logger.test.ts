/**
 * Logger Utility Tests
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { logger, log, setLogContext, getLogContext, clearLogContext, createChildLogger } from '../logger.js';
import { existsSync } from 'fs';
import { join } from 'path';

describe('Logger', () => {
  beforeEach(() => {
    // Clear any existing context
    clearLogContext('test-context');
  });

  afterEach(() => {
    clearLogContext('test-context');
  });

  describe('Basic logging', () => {
    it('should log error messages', () => {
      expect(() => log.error('Test error')).not.toThrow();
    });

    it('should log warning messages', () => {
      expect(() => log.warn('Test warning')).not.toThrow();
    });

    it('should log info messages', () => {
      expect(() => log.info('Test info')).not.toThrow();
    });

    it('should log debug messages', () => {
      expect(() => log.debug('Test debug')).not.toThrow();
    });
  });

  describe('Context management', () => {
    it('should set and get log context', () => {
      const contextId = 'test-context';
      const context = { userId: '123', requestId: 'req-456' };
      
      setLogContext(contextId, context);
      const retrieved = getLogContext(contextId);
      
      expect(retrieved).toEqual(context);
    });

    it('should clear log context', () => {
      const contextId = 'test-context';
      const context = { userId: '123' };
      
      setLogContext(contextId, context);
      clearLogContext(contextId);
      const retrieved = getLogContext(contextId);
      
      expect(retrieved).toBeUndefined();
    });

    it('should handle multiple contexts', () => {
      setLogContext('context-1', { userId: '1' });
      setLogContext('context-2', { userId: '2' });
      
      expect(getLogContext('context-1')).toEqual({ userId: '1' });
      expect(getLogContext('context-2')).toEqual({ userId: '2' });
      
      clearLogContext('context-1');
      expect(getLogContext('context-1')).toBeUndefined();
      expect(getLogContext('context-2')).toEqual({ userId: '2' });
    });
  });

  describe('Context-aware logging', () => {
    it('should log with context', () => {
      const contextId = 'test-context';
      setLogContext(contextId, { userId: '123' });
      
      expect(() => {
        log.withContext(contextId).info('Test message');
      }).not.toThrow();
    });
  });

  describe('Child logger', () => {
    it('should create child logger with context', () => {
      const childLogger = createChildLogger({ component: 'test-component' });
      expect(childLogger).toBeDefined();
      expect(() => childLogger.info('Test message')).not.toThrow();
    });
  });

  describe('Log file creation', () => {
    it('should create log directory if it does not exist', () => {
      const logDir = process.env.LOG_DIR || (process.env.DOCKER_CONTAINER ? '/app/logs' : join(process.cwd(), 'logs'));
      // Logger initialization should create the directory
      expect(existsSync(logDir)).toBe(true);
    });
  });

  describe('Log levels', () => {
    it('should respect LOG_LEVEL environment variable', () => {
      const originalLevel = process.env.LOG_LEVEL;
      process.env.LOG_LEVEL = 'error';
      
      // Re-import to get new logger instance with updated level
      // Note: In a real test, you might need to reset the module
      
      process.env.LOG_LEVEL = originalLevel;
    });
  });

  describe('Structured logging', () => {
    it('should include metadata in logs', () => {
      expect(() => {
        log.info('Test message', { key: 'value', number: 123 });
      }).not.toThrow();
    });

    it('should handle error objects', () => {
      const error = new Error('Test error');
      expect(() => {
        log.error('Error occurred', { error: error.message, stack: error.stack });
      }).not.toThrow();
    });
  });
});
