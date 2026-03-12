/**
 * Tests for logger module load when LOG_DIR does not exist (covers mkdirSync branch)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

vi.mock('fs', async () => {
  const actual = await vi.importActual<typeof import('fs')>('fs');
  return {
    ...actual,
    existsSync: vi.fn(),
    mkdirSync: vi.fn(),
  };
});

describe('logger module load', () => {
  const fakeLogDir = path.join(process.cwd(), 'logs-vitest-' + Date.now());

  beforeEach(() => {
    vi.mocked(fs.existsSync).mockReturnValue(false);
    process.env.LOG_DIR = fakeLogDir;
    vi.resetModules();
  });

  afterEach(() => {
    delete process.env.LOG_DIR;
    vi.resetModules();
  });

  it('creates log directory when it does not exist', async () => {
    await import('../logger.js');
    expect(fs.existsSync).toHaveBeenCalledWith(fakeLogDir);
    expect(fs.mkdirSync).toHaveBeenCalledWith(fakeLogDir, { recursive: true });
  });
});
