/**
 * Unit tests for CLI output utilities
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  formatTable,
  formatJSON,
  formatSuccess,
  formatError,
  formatWarning,
  formatInfo,
  formatSection,
  toErrorMessage,
} from '../output.js';

describe('CLI output', () => {
  let consoleLog: ReturnType<typeof vi.spyOn>;
  let consoleError: ReturnType<typeof vi.spyOn>;
  let consoleWarn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleLog = vi.spyOn(console, 'log').mockImplementation(() => {});
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLog.mockRestore();
    consoleError.mockRestore();
    consoleWarn.mockRestore();
  });

  describe('formatTable', () => {
    it('logs "No data to display" when data is empty', () => {
      formatTable([], ['a', 'b']);
      expect(consoleLog).toHaveBeenCalledWith('No data to display');
    });

    it('prints header and rows when data has entries', () => {
      formatTable([{ id: '1', name: 'Foo' }, { id: '2', name: 'Bar' }], ['id', 'name']);
      expect(consoleLog).toHaveBeenCalledTimes(4); // header, separator, row, row
      expect(consoleLog).toHaveBeenNthCalledWith(1, 'id | name');
      expect(consoleLog).toHaveBeenNthCalledWith(3, '1  | Foo ');
      expect(consoleLog).toHaveBeenNthCalledWith(4, '2  | Bar ');
    });

    it('uses empty string for missing column values', () => {
      formatTable([{ id: '1' }, { id: '2', name: 'Bar' }], ['id', 'name']);
      expect(consoleLog).toHaveBeenNthCalledWith(3, '1  |     ');
      expect(consoleLog).toHaveBeenNthCalledWith(4, '2  | Bar ');
    });
  });

  describe('formatJSON', () => {
    it('logs pretty-printed JSON by default', () => {
      formatJSON({ a: 1 });
      expect(consoleLog).toHaveBeenCalledWith('{\n  "a": 1\n}');
    });

    it('logs compact JSON when pretty is false', () => {
      formatJSON({ a: 1 }, false);
      expect(consoleLog).toHaveBeenCalledWith('{"a":1}');
    });
  });

  describe('formatSuccess', () => {
    it('logs success message with checkmark', () => {
      formatSuccess('Done');
      expect(consoleLog).toHaveBeenCalledWith('✅ Done');
    });
  });

  describe('formatError', () => {
    it('logs error message with cross', () => {
      formatError('Failed');
      expect(consoleError).toHaveBeenCalledWith('❌ Failed');
    });
  });

  describe('formatWarning', () => {
    it('logs warning message', () => {
      formatWarning('Careful');
      expect(consoleWarn).toHaveBeenCalledWith('⚠️  Careful');
    });
  });

  describe('formatInfo', () => {
    it('logs info message', () => {
      formatInfo('Note');
      expect(consoleLog).toHaveBeenCalledWith('ℹ️  Note');
    });
  });

  describe('formatSection', () => {
    it('logs section title and separator', () => {
      formatSection('My Section');
      expect(consoleLog).toHaveBeenCalledWith('');
      expect(consoleLog).toHaveBeenCalledWith('📋 My Section');
      expect(consoleLog).toHaveBeenCalledWith('─'.repeat(50));
    });
  });

  describe('toErrorMessage', () => {
    it('normalizes Error to message', () => {
      expect(toErrorMessage(new Error('err'))).toBe('err');
    });

    it('returns string as-is', () => {
      expect(toErrorMessage('hello')).toBe('hello');
    });
  });
});
