import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { checkConsistency, getDesignPalette } from '../consistency-engine.js';

function makeTempWorkspace(): string {
  return mkdtempSync(join(tmpdir(), 'consistency-'));
}

function addDesign(ws: string, id: string, params: Record<string, unknown>, type = 'logo') {
  const dir = join(ws, '.numex', 'designs', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'metadata.json'),
    JSON.stringify({
      id,
      type,
      format: 'svg',
      artifactPaths: ['logo.svg'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      params,
    }),
  );
}

describe('checkConsistency', () => {
  it('returns empty report for empty workspace', async () => {
    const ws = makeTempWorkspace();
    const report = await checkConsistency(ws);
    expect(report.totalDesigns).toBe(0);
    expect(report.issues).toHaveLength(0);
    expect(report.score).toBe(100);
    expect(report.colorConsistency).toBe(true);
  });

  it('returns good score for single design', async () => {
    const ws = makeTempWorkspace();
    addDesign(ws, 'd1', { primary_color: '#2563eb', text: 'App' });
    const report = await checkConsistency(ws);
    expect(report.totalDesigns).toBe(1);
    expect(report.score).toBe(100);
  });

  it('detects color conflicts between two logos with different primary colors', async () => {
    const ws = makeTempWorkspace();
    addDesign(ws, 'd1', { primary_color: '#2563eb', text: 'App' });
    addDesign(ws, 'd2', { primary_color: '#dc2626', text: 'App' });
    const report = await checkConsistency(ws);
    expect(report.colorConsistency).toBe(false);
    const colorIssue = report.issues.find((i) => i.message.includes('Multiple primary colors'));
    expect(colorIssue).toBeDefined();
  });
});

describe('getDesignPalette', () => {
  it('returns all colors across designs', async () => {
    const ws = makeTempWorkspace();
    addDesign(ws, 'd1', { primary_color: '#2563eb', secondary_color: '#64748b', text: 'App' });
    addDesign(ws, 'd2', { primary_color: '#dc2626', text: 'App' });
    const result = await getDesignPalette(ws);
    expect(result.colors).toContain('#2563eb');
    expect(result.colors).toContain('#64748b');
    expect(result.colors).toContain('#dc2626');
    expect(result.sources['#2563eb']).toContain('d1');
    expect(result.sources['#dc2626']).toContain('d2');
  });
});
