import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  saveVersion,
  getHistory,
  revertToVersion,
  getVersionArtifact,
} from '../design-versioning.service.js';

describe('design-versioning', () => {
  let workspacePath: string;
  const designId = 'test-design';

  beforeEach(() => {
    workspacePath = mkdtempSync(join(tmpdir(), 'numex-ver-'));
    mkdirSync(join(workspacePath, '.numex', 'designs', designId), { recursive: true });
  });

  afterEach(() => {
    rmSync(workspacePath, { recursive: true, force: true });
  });

  it('getHistory returns empty history for new design', async () => {
    const history = await getHistory(workspacePath, designId);
    expect(history.versions).toHaveLength(0);
    expect(history.currentVersion).toBe(0);
  });

  it('saveVersion creates v1 directory with artifacts', async () => {
    const artifacts = new Map([['logo.svg', '<svg>test</svg>']]);
    const ver = await saveVersion(workspacePath, designId, artifacts);
    expect(ver.version).toBe(1);
    expect(ver.artifactPaths).toContain('logo.svg');
  });

  it('saveVersion increments version number', async () => {
    const artifacts = new Map([['logo.svg', '<svg>v1</svg>']]);
    await saveVersion(workspacePath, designId, artifacts);
    const v2 = await saveVersion(workspacePath, designId, new Map([['logo.svg', '<svg>v2</svg>']]));
    expect(v2.version).toBe(2);
  });

  it('saveVersion records params and generatedBy', async () => {
    const artifacts = new Map([['logo.svg', '<svg>test</svg>']]);
    const ver = await saveVersion(workspacePath, designId, artifacts, { style: 'modern' }, 'ai');
    expect(ver.generatedBy).toBe('ai');
    expect(ver.params).toEqual({ style: 'modern' });
  });

  it('getHistory returns all versions after multiple saves', async () => {
    const artifacts = new Map([['logo.svg', '<svg>test</svg>']]);
    await saveVersion(workspacePath, designId, artifacts);
    await saveVersion(workspacePath, designId, artifacts);
    await saveVersion(workspacePath, designId, artifacts);
    const history = await getHistory(workspacePath, designId);
    expect(history.versions).toHaveLength(3);
    expect(history.currentVersion).toBe(3);
  });

  it('revertToVersion copies artifacts back to root', async () => {
    const v1Artifacts = new Map([['logo.svg', '<svg>v1</svg>']]);
    const v2Artifacts = new Map([['logo.svg', '<svg>v2</svg>']]);
    await saveVersion(workspacePath, designId, v1Artifacts);
    await saveVersion(workspacePath, designId, v2Artifacts);

    await revertToVersion(workspacePath, designId, 1);
    const content = await getVersionArtifact(workspacePath, designId, 1, 'logo.svg');
    expect(content).toBe('<svg>v1</svg>');
  });

  it('revertToVersion throws for non-existent version', async () => {
    await expect(revertToVersion(workspacePath, designId, 99)).rejects.toThrow(
      'Version 99 does not exist',
    );
  });

  it('getVersionArtifact reads artifact from version dir', async () => {
    const artifacts = new Map([['logo.svg', '<svg>artifact-test</svg>']]);
    await saveVersion(workspacePath, designId, artifacts);
    const content = await getVersionArtifact(workspacePath, designId, 1, 'logo.svg');
    expect(content).toBe('<svg>artifact-test</svg>');
  });

  it('multiple versions can coexist (v1, v2, v3)', async () => {
    for (let i = 1; i <= 3; i++) {
      await saveVersion(workspacePath, designId, new Map([['logo.svg', `<svg>v${i}</svg>`]]));
    }
    for (let i = 1; i <= 3; i++) {
      const content = await getVersionArtifact(workspacePath, designId, i, 'logo.svg');
      expect(content).toBe(`<svg>v${i}</svg>`);
    }
  });
});
