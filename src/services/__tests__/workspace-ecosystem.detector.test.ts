/**
 * Unit Tests for Workspace Ecosystem Detector (Issue #83)
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, writeFile, rm } from 'fs/promises';
import path from 'path';
const { join } = path;
import { tmpdir } from 'os';
import { detectEcosystems } from '../workspace-ecosystem.detector.js';

describe('workspace-ecosystem.detector', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'numex-eco-'));
  });

  afterEach(async () => {
    try {
      await rm(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  async function addFile(file: string, content = '') {
    await writeFile(join(tmpDir, file), content || '\n');
  }

  it('returns empty ecosystems and null primary when no manifests exist', async () => {
    const result = await detectEcosystems(tmpDir);
    expect(result.ecosystems).toEqual([]);
    expect(result.primary).toBeNull();
  });

  it('detects node when package.json exists', async () => {
    await addFile('package.json', '{}');
    const result = await detectEcosystems(tmpDir);
    expect(result.ecosystems).toContainEqual({ type: 'node' });
    expect(result.primary).toBe('node');
  });

  it('detects go when go.mod exists', async () => {
    await addFile('go.mod', 'module foo\n');
    const result = await detectEcosystems(tmpDir);
    expect(result.ecosystems).toContainEqual({ type: 'go' });
    expect(result.primary).toBe('go');
  });

  it('detects rust when Cargo.toml exists', async () => {
    await addFile('Cargo.toml', '[package]\nname = "foo"\n');
    const result = await detectEcosystems(tmpDir);
    expect(result.ecosystems).toContainEqual({ type: 'rust' });
    expect(result.primary).toBe('rust');
  });

  it('detects python with poetry when pyproject.toml exists', async () => {
    await addFile('pyproject.toml', '[tool.poetry]\nname = "foo"\n');
    const result = await detectEcosystems(tmpDir);
    expect(result.ecosystems).toContainEqual({ type: 'python', tool: 'poetry' });
    expect(result.primary).toBe('python');
  });

  it('detects python with pip when requirements.txt exists', async () => {
    await addFile('requirements.txt', 'requests\n');
    const result = await detectEcosystems(tmpDir);
    expect(result.ecosystems).toContainEqual({ type: 'python', tool: 'pip' });
    expect(result.primary).toBe('python');
  });

  it('detects make when Makefile exists', async () => {
    await addFile('Makefile', 'build:\n\techo ok\n');
    const result = await detectEcosystems(tmpDir);
    expect(result.ecosystems).toContainEqual({ type: 'make' });
    expect(result.primary).toBe('make');
  });

  it('primary is node when both package.json and go.mod exist (priority)', async () => {
    await addFile('package.json', '{}');
    await addFile('go.mod', 'module foo\n');
    const result = await detectEcosystems(tmpDir);
    expect(result.ecosystems).toHaveLength(2);
    expect(result.ecosystems.some((e) => e.type === 'node')).toBe(true);
    expect(result.ecosystems.some((e) => e.type === 'go')).toBe(true);
    expect(result.primary).toBe('node');
  });

  it('primary is go when go.mod and Cargo.toml exist (no node)', async () => {
    await addFile('go.mod', 'module foo\n');
    await addFile('Cargo.toml', '[package]\n');
    const result = await detectEcosystems(tmpDir);
    expect(result.primary).toBe('go');
  });

  it('resolves workspace path', async () => {
    await addFile('package.json', '{}');
    const result = await detectEcosystems(join(tmpDir, '..', path.basename(tmpDir)));
    expect(result.primary).toBe('node');
  });
});
