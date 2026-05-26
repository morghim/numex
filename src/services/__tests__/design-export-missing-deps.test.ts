/**
 * Design Export tests when optional deps (@resvg/resvg-js or sharp) are missing.
 * Covers loadResvg/loadSharp catch paths.
 */

import { join } from 'path';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('@resvg/resvg-js', () => {
  throw new Error('Export requires @resvg/resvg-js. Install it: npm install @resvg/resvg-js');
});

describe('design-export missing deps', () => {
  let workspacePath: string;
  const SIMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle r="10"/></svg>`;

  beforeEach(() => {
    workspacePath = mkdtempSync(join(process.env.TMPDIR || '/tmp', 'design-export-deps-'));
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

  it('throws when @resvg/resvg-js is not available', async () => {
    const { exportDesign } = await import('../design-export.js');
    await expect(
      exportDesign(workspacePath, 'test-design', { format: 'png' })
    ).rejects.toThrow(/Export requires @resvg\/resvg-js/);
  });
});
