/**
 * Design Export test when sharp is missing.
 * Covers loadSharp() catch path. Run only when @resvg/resvg-js is installed so loadResvg succeeds.
 */

import { join } from 'path';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('sharp', () => {
  throw new Error('Export requires sharp. Install it: npm install sharp');
});

describe('design-export sharp missing', () => {
  let workspacePath: string;
  const SIMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle r="10"/></svg>`;

  beforeEach(() => {
    workspacePath = mkdtempSync(join(process.env.TMPDIR || '/tmp', 'design-export-sharp-'));
    const designDir = join(workspacePath, '.numex', 'designs', 'test-design');
    mkdirSync(designDir, { recursive: true });
    writeFileSync(join(designDir, 'logo.svg'), SIMPLE_SVG);
    writeFileSync(
      join(designDir, 'metadata.json'),
      JSON.stringify({
        id: 'test-design',
        type: 'logo',
        format: 'svg',
        artifactPaths: ['logo.svg'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );
  });

  afterEach(() => {
    try {
      rmSync(workspacePath, { recursive: true });
    } catch {
      // ignore
    }
  });

  it('throws when sharp is not available', async () => {
    try {
      await import('@resvg/resvg-js');
    } catch {
      return; // skip if resvg not installed; we only cover sharp error path here
    }
    const { exportDesign } = await import('../design-export.js');
    await expect(
      exportDesign(workspacePath, 'test-design', { format: 'png' })
    ).rejects.toThrow(/Export requires sharp/);
  });
});
