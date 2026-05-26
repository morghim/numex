/**
 * Tests for consistency-engine (checkConsistency, getDesignPalette) with mocked fs
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs/promises';
import * as path from 'path';
import { checkConsistency, getDesignPalette } from '../consistency-engine.js';

vi.mock('fs/promises');
vi.mock('../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

describe('consistency-engine', () => {
  const workspacePath = '/tmp/ws';

  beforeEach(() => {
    vi.mocked(fs.readdir).mockReset();
    vi.mocked(fs.readFile).mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('checkConsistency', () => {
    it('returns no designs when dir does not exist', async () => {
      vi.mocked(fs.readdir).mockRejectedValueOnce(new Error('ENOENT'));
      const out = await checkConsistency(workspacePath);
      expect(out.totalDesigns).toBe(0);
      expect(out.issues).toEqual([]);
      expect(out.score).toBe(100);
      expect(out.colorConsistency).toBe(true);
      expect(out.summary).toBe('No designs found.');
    });

    it('returns empty designs when readdir returns empty', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce([]);
      const out = await checkConsistency(workspacePath);
      expect(out.totalDesigns).toBe(0);
      expect(out.issues).toEqual([]);
    });

    it('loads designs from metadata.json and reports consistency', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['design1', 'design2']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({
            id: 'design1',
            type: 'logo',
            params: { primary_color: '#FF0000', text: 'Project A' },
          })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            id: 'design2',
            type: 'logo',
            params: { primary_color: '#00FF00', text: 'Project A' },
          })
        );
      const out = await checkConsistency(workspacePath);
      expect(out.totalDesigns).toBe(2);
      expect(out.issues.length).toBeGreaterThanOrEqual(1);
      expect(out.score).toBeLessThanOrEqual(100);
      expect(out.colorConsistency).toBe(false);
    });

    it('skips unreadable metadata entries', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['good', 'bad']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'good', type: 'logo', params: {} })
        )
        .mockRejectedValueOnce(new Error('read error'));
      const out = await checkConsistency(workspacePath);
      expect(out.totalDesigns).toBe(1);
    });

    it('reports single design as consistent', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['one']);
      vi.mocked(fs.readFile).mockResolvedValueOnce(
        JSON.stringify({ id: 'one', type: 'logo', params: {} })
      );
      const out = await checkConsistency(workspacePath);
      expect(out.totalDesigns).toBe(1);
      expect(out.issues).toEqual([]);
      expect(out.summary).toContain('All 1 designs are consistent');
    });

    it('handles design with no params (extractColors uses empty object)', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['noParams']);
      vi.mocked(fs.readFile).mockResolvedValueOnce(
        JSON.stringify({ id: 'noParams', type: 'logo' })
      );
      const out = await checkConsistency(workspacePath);
      expect(out.totalDesigns).toBe(1);
      expect(out.issues).toEqual([]);
    });

    it('skips brand kit when kit has no palette', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['logo1', 'brand1']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'logo1', type: 'logo', params: { primary_color: '#111' } })
        )
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'brand1', type: 'branding', params: {} })
        )
        .mockResolvedValueOnce(JSON.stringify({}));
      const out = await checkConsistency(workspacePath);
      expect(out.totalDesigns).toBe(2);
      expect(out.issues.filter((i) => i.message.includes('differs from brand kit'))).toHaveLength(0);
    });

    it('checks brand kit vs logo colors when branding design has brand-kit', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['logo1', 'brand1']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({
            id: 'logo1',
            type: 'logo',
            params: { primary_color: '#FF0000', secondary_color: '#00FF00' },
          })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            id: 'brand1',
            type: 'branding',
            params: {},
          })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            palette: {
              primary: { hex: '#0000FF' },
              secondary: { hex: '#00FF00' },
            },
          })
        );
      const out = await checkConsistency(workspacePath);
      expect(out.totalDesigns).toBe(2);
      expect(out.issues.some((i) => i.message.includes('differs from brand kit'))).toBe(true);
    });

    it('skips brand kit check when brand-kit.json is missing or unreadable', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['logo1', 'brand1']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'logo1', type: 'logo', params: { primary_color: '#111' } })
        )
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'brand1', type: 'branding', params: {} })
        )
        .mockRejectedValueOnce(new Error('ENOENT'));
      const out = await checkConsistency(workspacePath);
      expect(out.totalDesigns).toBe(2);
      expect(out.issues.filter((i) => i.message.includes('differs from brand kit'))).toHaveLength(0);
    });

    it('collects hex from nested palette objects (no top-level hex)', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['brand1']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'brand1', type: 'branding', params: {} })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            palette: {
              primary: { light: { hex: '#ffffff' }, dark: { hex: '#000000' } },
            },
          })
        );
      const palette = await getDesignPalette(workspacePath);
      expect(palette.colors).toContain('#ffffff');
      expect(palette.colors).toContain('#000000');
      expect(palette.sources['#ffffff']).toContain('brand1');
      expect(palette.sources['#000000']).toContain('brand1');
    });

    it('reports logo secondary color differing from brand kit secondary', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['logo1', 'brand1']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({
            id: 'logo1',
            type: 'logo',
            params: { primary_color: '#0000FF', secondary_color: '#FF00FF' },
          })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            id: 'brand1',
            type: 'branding',
            params: {},
          })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            palette: {
              primary: { hex: '#0000FF' },
              secondary: { hex: '#00FF00' },
            },
          })
        );
      const out = await checkConsistency(workspacePath);
      const secondaryIssue = out.issues.find(
        (i) => i.field === 'params.secondary_color' && i.message.includes('differs from brand kit secondary')
      );
      expect(secondaryIssue).toBeDefined();
      expect(secondaryIssue!.message).toContain('FF00FF');
      expect(secondaryIssue!.message.toLowerCase()).toContain('00ff00');
    });

    it('reports inconsistent project names', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['a', 'b']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'a', type: 'logo', params: { text: 'NameA' } })
        )
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'b', type: 'logo', params: { projectName: 'NameB' } })
        );
      const out = await checkConsistency(workspacePath);
      expect(out.issues.some((i) => i.message.includes('Inconsistent project names'))).toBe(true);
    });
  });

  describe('getDesignPalette', () => {
    it('returns empty when no designs', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce([]);
      const out = await getDesignPalette(workspacePath);
      expect(out.colors).toEqual([]);
      expect(out.sources).toEqual({});
    });

    it('collects colors from design params', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['d1']);
      vi.mocked(fs.readFile).mockResolvedValueOnce(
        JSON.stringify({
          id: 'd1',
          type: 'logo',
          params: { primary_color: '#FF0000', secondary_color: '#00FF00' },
        })
      );
      const out = await getDesignPalette(workspacePath);
      expect(out.colors.length).toBeGreaterThanOrEqual(1);
      expect(Object.keys(out.sources).length).toBeGreaterThanOrEqual(1);
    });

    it('includes brand-kit palette for branding designs', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['brand1']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'brand1', type: 'branding', params: {} })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            palette: {
              primary: { hex: '#ABCDEF' },
            },
          })
        );
      const out = await getDesignPalette(workspacePath);
      expect(out.colors.some((c) => c.includes('abcd'))).toBe(true);
    });

    it('extracts palette value as string and nested object without hex', async () => {
      vi.mocked(fs.readdir).mockResolvedValueOnce(['brand1']);
      vi.mocked(fs.readFile)
        .mockResolvedValueOnce(
          JSON.stringify({ id: 'brand1', type: 'branding', params: {} })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            palette: {
              primary: { hex: '#111111' },
              accent: '#222222',
              nested: { sub: { hex: '#333333' } },
            },
          })
        );
      const out = await getDesignPalette(workspacePath);
      expect(out.colors).toContain('#111111');
      expect(out.colors).toContain('#222222');
      expect(out.colors).toContain('#333333');
      expect(out.sources['#111111']).toContain('brand1');
    });
  });
});
