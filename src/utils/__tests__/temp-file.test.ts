/**
 * Tests for temp-file helper (withTempFile)
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { withTempFile } from '../temp-file.js';
import { promises as fs } from 'fs';

vi.mock('fs', () => ({
  promises: {
    writeFile: vi.fn(),
    rm: vi.fn(),
  },
}));

describe('withTempFile', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('writes content and returns path and cleanup', async () => {
    vi.mocked(fs.writeFile).mockResolvedValueOnce(undefined);
    vi.mocked(fs.rm).mockResolvedValueOnce(undefined);

    const result = await withTempFile('content', 'prefix');
    expect(result.filePath).toBeDefined();
    expect(result.filePath).toContain('prefix-');
    expect(result.cleanup).toBeInstanceOf(Function);
    expect(fs.writeFile).toHaveBeenCalledWith(
      result.filePath,
      'content',
      'utf-8'
    );

    await result.cleanup();
    expect(fs.rm).toHaveBeenCalledWith(result.filePath, { force: true });
  });

  it('cleanup ignores rm errors', async () => {
    vi.mocked(fs.writeFile).mockResolvedValueOnce(undefined);
    vi.mocked(fs.rm).mockRejectedValueOnce(new Error('rm failed'));

    const result = await withTempFile('x', 'p');
    await expect(result.cleanup()).resolves.toBeUndefined();
  });
});
