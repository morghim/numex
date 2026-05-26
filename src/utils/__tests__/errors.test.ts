/**
 * Tests for shared error-handling utilities
 */

import { describe, it, expect } from 'vitest';
import { toErrorMessage, toError, execErrorDetails } from '../errors.js';

describe('toErrorMessage', () => {
  it('should extract message from Error instance', () => {
    expect(toErrorMessage(new Error('oops'))).toBe('oops');
  });

  it('should return string values as-is', () => {
    expect(toErrorMessage('plain string')).toBe('plain string');
  });

  it('should convert numbers to string', () => {
    expect(toErrorMessage(42)).toBe('42');
  });

  it('should convert null to string', () => {
    expect(toErrorMessage(null)).toBe('null');
  });

  it('should convert undefined to string', () => {
    expect(toErrorMessage(undefined)).toBe('undefined');
  });

  it('should convert objects to string', () => {
    expect(toErrorMessage({ code: 'ERR' })).toBe('[object Object]');
  });

  it('should handle Error subclasses', () => {
    expect(toErrorMessage(new TypeError('bad type'))).toBe('bad type');
    expect(toErrorMessage(new RangeError('out of range'))).toBe('out of range');
  });
});

describe('toError', () => {
  it('should return Error instances unchanged', () => {
    const err = new Error('test');
    expect(toError(err)).toBe(err);
  });

  it('should wrap strings in Error', () => {
    const result = toError('string error');
    expect(result).toBeInstanceOf(Error);
    expect(result.message).toBe('string error');
  });

  it('should wrap numbers in Error', () => {
    const result = toError(404);
    expect(result).toBeInstanceOf(Error);
    expect(result.message).toBe('404');
  });

  it('should wrap null in Error', () => {
    const result = toError(null);
    expect(result).toBeInstanceOf(Error);
    expect(result.message).toBe('null');
  });

  it('should preserve Error subclasses', () => {
    const err = new TypeError('bad');
    expect(toError(err)).toBe(err);
    expect(toError(err)).toBeInstanceOf(TypeError);
  });
});

describe('execErrorDetails', () => {
  it('should extract stderr and message from exec-like error', () => {
    const err = {
      stderr: Buffer.from('command not found'),
      stdout: Buffer.from(''),
      message: 'exec failed',
    };
    const result = execErrorDetails(err);
    expect(result.stderr).toBe('command not found');
    expect(result.stdout).toBe('');
    expect(result.message).toBe('command not found'); // stderr takes priority
  });

  it('should fall back to message when stderr is empty', () => {
    const err = new Error('something broke');
    const result = execErrorDetails(err);
    expect(result.stderr).toBe('');
    expect(result.message).toBe('something broke');
  });

  it('should handle string stderr/stdout', () => {
    const err = {
      stderr: 'string stderr',
      stdout: 'string stdout',
    };
    const result = execErrorDetails(err);
    expect(result.stderr).toBe('string stderr');
    expect(result.stdout).toBe('string stdout');
    expect(result.message).toBe('string stderr');
  });

  it('should handle plain string error', () => {
    const result = execErrorDetails('just a string');
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe('');
    expect(result.message).toBe('just a string');
  });

  it('should handle null/undefined error', () => {
    const result = execErrorDetails(null);
    expect(result.stderr).toBe('');
    expect(result.message).toBe('null');
  });

  it('should use err.message when stderr empty and err is Error', () => {
    const err = new Error('custom message');
    const result = execErrorDetails(err);
    expect(result.message).toBe('custom message');
  });

  it('should use String(err) when stderr empty and err is not Error', () => {
    const err = { stdout: Buffer.from('out'), stderr: '' };
    const result = execErrorDetails(err);
    expect(result.stdout).toBe('out');
    expect(result.stderr).toBe('');
    expect(result.message).toBe('[object Object]');
  });
});
