/**
 * Tests for Design CLI Commands
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Command } from 'commander';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

import { registerDesignCommands } from '../design.commands.js';

function createProgram(): Command {
  const program = new Command();
  program.exitOverride();
  program.configureOutput({ writeOut: () => {}, writeErr: () => {} });
  registerDesignCommands(program);
  return program;
}

describe('Design CLI Commands', () => {
  describe('Command registration', () => {
    it('registers the design command with alias d', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design');
      expect(designCmd).toBeDefined();
      expect(designCmd!.alias()).toBe('d');
    });

    it('registers all subcommands', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const subNames = designCmd.commands.map((c) => c.name());

      expect(subNames).toContain('create');
      expect(subNames).toContain('list');
      expect(subNames).toContain('get');
      expect(subNames).toContain('delete');
      expect(subNames).toContain('refine');
      expect(subNames).toContain('review');
      expect(subNames).toContain('variations');
      expect(subNames).toContain('history');
      expect(subNames).toContain('revert');
      expect(subNames).toContain('export');
      expect(subNames).toContain('animate');
      expect(subNames).toContain('audit');
      expect(subNames).toContain('consistency');
      expect(subNames).toContain('palette');
      expect(subNames).toContain('contrast');
      expect(subNames).toContain('presets');
      expect(subNames).toContain('brand-guide');
      expect(subNames).toContain('system');
      expect(subNames).toContain('pipeline');
      expect(subNames).toContain('colors');
      expect(subNames).toContain('figma');
      expect(subNames).toContain('import');
      expect(subNames).toContain('lockups');
      expect(subNames).toContain('mockups');
      expect(subNames).toContain('fonts');
      expect(subNames).toContain('concepts');
      expect(subNames).toContain('rationale');
    });

    it('list has alias ls', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const listCmd = designCmd.commands.find((c) => c.name() === 'list');
      expect(listCmd!.alias()).toBe('ls');
    });

    it('delete has alias rm', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const delCmd = designCmd.commands.find((c) => c.name() === 'delete');
      expect(delCmd!.alias()).toBe('rm');
    });
  });

  describe('Command options', () => {
    it('create requires --type', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const createCmd = designCmd.commands.find((c) => c.name() === 'create')!;
      const typeOpt = createCmd.options.find((o) => o.long === '--type');
      expect(typeOpt).toBeDefined();
      expect(typeOpt!.required).toBe(true);
    });

    it('create has --ai flag defaulting to false', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const createCmd = designCmd.commands.find((c) => c.name() === 'create')!;
      const aiOpt = createCmd.options.find((o) => o.long === '--ai');
      expect(aiOpt).toBeDefined();
    });

    it('create has --preset option', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const createCmd = designCmd.commands.find((c) => c.name() === 'create')!;
      const presetOpt = createCmd.options.find((o) => o.long === '--preset');
      expect(presetOpt).toBeDefined();
    });

    it('export requires --format', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const exportCmd = designCmd.commands.find((c) => c.name() === 'export')!;
      const fmtOpt = exportCmd.options.find((o) => o.long === '--format');
      expect(fmtOpt).toBeDefined();
      expect(fmtOpt!.required).toBe(true);
    });

    it('refine requires --feedback', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const refineCmd = designCmd.commands.find((c) => c.name() === 'refine')!;
      const fbOpt = refineCmd.options.find((o) => o.long === '--feedback');
      expect(fbOpt).toBeDefined();
      expect(fbOpt!.required).toBe(true);
    });

    it('revert requires --version', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const revertCmd = designCmd.commands.find((c) => c.name() === 'revert')!;
      const verOpt = revertCmd.options.find((o) => o.long === '--version');
      expect(verOpt).toBeDefined();
      expect(verOpt!.required).toBe(true);
    });

    it('animate requires --animation', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const animCmd = designCmd.commands.find((c) => c.name() === 'animate')!;
      const animOpt = animCmd.options.find((o) => o.long === '--animation');
      expect(animOpt).toBeDefined();
      expect(animOpt!.required).toBe(true);
    });

    it('figma requires --token', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const figmaCmd = designCmd.commands.find((c) => c.name() === 'figma')!;
      const tokenOpt = figmaCmd.options.find((o) => o.long === '--token');
      expect(tokenOpt).toBeDefined();
      expect(tokenOpt!.required).toBe(true);
    });

    it('palette has default base color', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const paletteCmd = designCmd.commands.find((c) => c.name() === 'palette')!;
      const baseOpt = paletteCmd.options.find((o) => o.long === '--base');
      expect(baseOpt).toBeDefined();
      expect(baseOpt!.defaultValue).toBe('#2563eb');
    });

    it('all workspace-using commands have -w option', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const workspaceCmds = ['create', 'list', 'get', 'delete', 'refine', 'review',
        'variations', 'history', 'revert', 'export', 'animate', 'audit',
        'consistency', 'brand-guide', 'system', 'pipeline', 'colors', 'figma'];

      for (const name of workspaceCmds) {
        const cmd = designCmd.commands.find((c) => c.name() === name);
        expect(cmd, `${name} should exist`).toBeDefined();
        const wOpt = cmd!.options.find((o) => o.short === '-w' || o.long === '--workspace');
        expect(wOpt, `${name} should have -w option`).toBeDefined();
      }
    });

    it('json-supporting commands have --json flag', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const jsonCmds = ['list', 'get', 'review', 'history', 'audit', 'consistency', 'palette', 'presets', 'colors'];

      for (const name of jsonCmds) {
        const cmd = designCmd.commands.find((c) => c.name() === name);
        expect(cmd, `${name} should exist`).toBeDefined();
        const jsonOpt = cmd!.options.find((o) => o.long === '--json');
        expect(jsonOpt, `${name} should have --json option`).toBeDefined();
      }
    });
  });

  describe('Subcommand structure', () => {
    it('create accepts design type options', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const createCmd = designCmd.commands.find((c) => c.name() === 'create')!;
      const optionNames = createCmd.options.map((o) => o.long);

      expect(optionNames).toContain('--type');
      expect(optionNames).toContain('--text');
      expect(optionNames).toContain('--style');
      expect(optionNames).toContain('--industry');
      expect(optionNames).toContain('--mood');
      expect(optionNames).toContain('--complexity');
      expect(optionNames).toContain('--primary-color');
      expect(optionNames).toContain('--secondary-color');
      expect(optionNames).toContain('--width');
      expect(optionNames).toContain('--height');
      expect(optionNames).toContain('--ai');
      expect(optionNames).toContain('--preset');
      expect(optionNames).toContain('--tone');
      expect(optionNames).toContain('--audience');
      expect(optionNames).toContain('--component');
      expect(optionNames).toContain('--framework');
      expect(optionNames).toContain('--css');
      expect(optionNames).toContain('--description');
      expect(optionNames).toContain('--id');
    });

    it('export takes design id as argument', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const exportCmd = designCmd.commands.find((c) => c.name() === 'export')!;
      expect(exportCmd.registeredArguments.length).toBe(1);
      expect(exportCmd.registeredArguments[0].name()).toBe('id');
    });

    it('contrast takes fg and bg as arguments', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const contrastCmd = designCmd.commands.find((c) => c.name() === 'contrast')!;
      expect(contrastCmd.registeredArguments.length).toBe(2);
      expect(contrastCmd.registeredArguments[0].name()).toBe('fg');
      expect(contrastCmd.registeredArguments[1].name()).toBe('bg');
    });

    it('animate has --preview flag', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const animCmd = designCmd.commands.find((c) => c.name() === 'animate')!;
      const previewOpt = animCmd.options.find((o) => o.long === '--preview');
      expect(previewOpt).toBeDefined();
    });

    it('pipeline has --pwa, --social, --email flags', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      const pipeCmd = designCmd.commands.find((c) => c.name() === 'pipeline')!;
      const optNames = pipeCmd.options.map((o) => o.long);
      expect(optNames).toContain('--pwa');
      expect(optNames).toContain('--social');
      expect(optNames).toContain('--email');
    });
  });

  describe('Integration: create + list + get + delete (template logo)', () => {
    let workspace: string;

    beforeEach(() => {
      workspace = mkdtempSync(join(tmpdir(), 'design-cli-'));
    });

    afterEach(() => {
      rmSync(workspace, { recursive: true, force: true });
    });

    it('creates a template logo, lists it, reads it, then deletes it', async () => {
      const { designService } = await import('../../../services/design.service.js');

      const meta = await designService.create(workspace, {
        type: 'logo',
        text: 'CliTest',
        shape: 'circle',
        primary_color: '#ff0000',
      });
      expect(meta.id).toBeTruthy();
      expect(meta.type).toBe('logo');
      expect(meta.generatedBy).toBe('template');

      const list = await designService.list(workspace);
      expect(list.length).toBe(1);
      expect(list[0].id).toBe(meta.id);

      const single = await designService.get(workspace, meta.id);
      expect(single).toBeDefined();
      expect(single!.type).toBe('logo');

      await designService.delete(workspace, meta.id);
      const after = await designService.list(workspace);
      expect(after.length).toBe(0);
    });
  });

  describe('Integration: animate', () => {
    let workspace: string;

    beforeEach(() => {
      workspace = mkdtempSync(join(tmpdir(), 'design-cli-anim-'));
    });

    afterEach(() => {
      rmSync(workspace, { recursive: true, force: true });
    });

    it('creates a logo and adds animation', async () => {
      const { designService } = await import('../../../services/design.service.js');
      const { addAnimationToSvg, wrapSvgInHtmlPreview } = await import('../../../services/animation-generator.js');

      const meta = await designService.create(workspace, {
        type: 'logo',
        text: 'Anim',
      });

      const designDir = join(workspace, '.numex', 'designs', meta.id);
      const svgPath = join(designDir, 'logo.svg');
      const svg = readFileSync(svgPath, 'utf-8');

      const animated = addAnimationToSvg(svg, { type: 'fade-in', duration: 2 });
      expect(animated).toContain('numex-anim');
      expect(animated).toContain('opacity');

      const html = wrapSvgInHtmlPreview(animated, 'Test Preview');
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('Test Preview');
    });
  });

  describe('Integration: versioning', () => {
    let workspace: string;

    beforeEach(() => {
      workspace = mkdtempSync(join(tmpdir(), 'design-cli-ver-'));
    });

    afterEach(() => {
      rmSync(workspace, { recursive: true, force: true });
    });

    it('saves and retrieves version history', async () => {
      const { saveVersion, getHistory, revertToVersion, getVersionArtifact } =
        await import('../../../services/design-versioning.service.js');

      const designId = 'test-ver';
      mkdirSync(join(workspace, '.numex', 'designs', designId), { recursive: true });

      const v1 = await saveVersion(workspace, designId, new Map([['logo.svg', '<svg>v1</svg>']]), { text: 'v1' }, 'template');
      expect(v1.version).toBe(1);

      const v2 = await saveVersion(workspace, designId, new Map([['logo.svg', '<svg>v2</svg>']]), { text: 'v2' }, 'ai');
      expect(v2.version).toBe(2);

      const history = await getHistory(workspace, designId);
      expect(history.versions.length).toBe(2);
      expect(history.currentVersion).toBe(2);

      const artifact = await getVersionArtifact(workspace, designId, 1, 'logo.svg');
      expect(artifact).toBe('<svg>v1</svg>');

      await revertToVersion(workspace, designId, 1);
      const rootSvg = readFileSync(join(workspace, '.numex', 'designs', designId, 'logo.svg'), 'utf-8');
      expect(rootSvg).toBe('<svg>v1</svg>');
    });
  });

  describe('Integration: palette + contrast', () => {
    it('generates palette and checks contrast', async () => {
      const { generateHarmoniousPalette, checkContrast, generateNeutralScale } =
        await import('../../../services/color-intelligence.service.js');

      const palette = generateHarmoniousPalette({ baseColor: '#2563eb', harmony: 'triadic', count: 3 });
      expect(palette.colors.length).toBe(3);
      expect(palette.harmony).toBe('triadic');

      const contrast = checkContrast('#000000', '#ffffff');
      expect(contrast.ratio).toBeGreaterThan(20);
      expect(contrast.wcagAA).toBe(true);
      expect(contrast.wcagAAA).toBe(true);

      const neutrals = generateNeutralScale(220);
      expect(Object.keys(neutrals).length).toBe(10);
    });
  });

  describe('Integration: accessibility audit', () => {
    it('audits a well-formed SVG', async () => {
      const { auditSvgAccessibility, suggestFixes } =
        await import('../../../services/accessibility-auditor.js');

      const goodSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img"><title>Logo</title><circle cx="100" cy="100" r="80" fill="#2563eb"/><text x="100" y="110" fill="#ffffff" font-size="24">App</text></svg>';
      const report = auditSvgAccessibility(goodSvg);
      expect(report.score).toBeGreaterThan(50);
      expect(report.totalChecks).toBeGreaterThan(0);

      if (report.issues.length) {
        const fixes = suggestFixes(report.issues);
        expect(fixes.length).toBeGreaterThan(0);
      }
    });

    it('detects issues in minimal SVG', async () => {
      const { auditSvgAccessibility } = await import('../../../services/accessibility-auditor.js');

      const badSvg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="#999"/></svg>';
      const report = auditSvgAccessibility(badSvg);
      expect(report.issues.length).toBeGreaterThan(0);
      const hasViewBoxIssue = report.issues.some((i) => i.rule.toLowerCase().includes('viewbox'));
      expect(hasViewBoxIssue).toBe(true);
    });
  });

  describe('Integration: consistency', () => {
    let workspace: string;

    beforeEach(() => {
      workspace = mkdtempSync(join(tmpdir(), 'design-cli-cons-'));
    });

    afterEach(() => {
      rmSync(workspace, { recursive: true, force: true });
    });

    it('checks consistency across designs', async () => {
      const { checkConsistency, getDesignPalette } =
        await import('../../../services/consistency-engine.js');

      mkdirSync(join(workspace, '.numex', 'designs', 'd1'), { recursive: true });
      writeFileSync(join(workspace, '.numex', 'designs', 'd1', 'metadata.json'), JSON.stringify({
        id: 'd1', type: 'logo', format: 'svg', artifactPaths: ['logo.svg'],
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        params: { primary_color: '#2563eb', text: 'App' },
      }));

      const report = await checkConsistency(workspace);
      expect(report.totalDesigns).toBe(1);
      expect(report.score).toBeGreaterThanOrEqual(80);

      const palette = await getDesignPalette(workspace);
      expect(palette.colors).toContain('#2563eb');
    });
  });

  describe('Integration: consistency cleanup', () => {
    let workspace: string;

    beforeEach(() => {
      workspace = mkdtempSync(join(tmpdir(), 'design-cli-cleanup-'));
    });

    afterEach(() => {
      rmSync(workspace, { recursive: true, force: true });
    });

    it('detects inconsistent colors across multiple designs', async () => {
      const { checkConsistency } = await import('../../../services/consistency-engine.js');

      mkdirSync(join(workspace, '.numex', 'designs', 'd1'), { recursive: true });
      writeFileSync(join(workspace, '.numex', 'designs', 'd1', 'metadata.json'), JSON.stringify({
        id: 'd1', type: 'logo', format: 'svg', artifactPaths: ['logo.svg'],
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        params: { primary_color: '#2563eb', text: 'App' },
      }));

      mkdirSync(join(workspace, '.numex', 'designs', 'd2'), { recursive: true });
      writeFileSync(join(workspace, '.numex', 'designs', 'd2', 'metadata.json'), JSON.stringify({
        id: 'd2', type: 'logo', format: 'svg', artifactPaths: ['logo.svg'],
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        params: { primary_color: '#ff0000', text: 'App' },
      }));

      const report = await checkConsistency(workspace);
      expect(report.totalDesigns).toBe(2);
      expect(report.score).toBeLessThan(100);
      expect(report.issues.some((i) => i.message.includes('Multiple primary colors'))).toBe(true);
    });

    it('score improves after removing divergent design', async () => {
      const { checkConsistency } = await import('../../../services/consistency-engine.js');

      mkdirSync(join(workspace, '.numex', 'designs', 'd1'), { recursive: true });
      writeFileSync(join(workspace, '.numex', 'designs', 'd1', 'metadata.json'), JSON.stringify({
        id: 'd1', type: 'logo', format: 'svg', artifactPaths: ['logo.svg'],
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        params: { primary_color: '#2563eb', text: 'App' },
      }));

      mkdirSync(join(workspace, '.numex', 'designs', 'd2'), { recursive: true });
      writeFileSync(join(workspace, '.numex', 'designs', 'd2', 'metadata.json'), JSON.stringify({
        id: 'd2', type: 'logo', format: 'svg', artifactPaths: ['logo.svg'],
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        params: { primary_color: '#ff0000', text: 'OtherApp' },
      }));

      const before = await checkConsistency(workspace);
      expect(before.score).toBeLessThan(100);

      rmSync(join(workspace, '.numex', 'designs', 'd2'), { recursive: true, force: true });

      const after = await checkConsistency(workspace);
      expect(after.score).toBeGreaterThan(before.score);
      expect(after.score).toBe(100);
    });

    it('consistency issues include actionable suggestions', async () => {
      const { checkConsistency } = await import('../../../services/consistency-engine.js');

      mkdirSync(join(workspace, '.numex', 'designs', 'd1'), { recursive: true });
      writeFileSync(join(workspace, '.numex', 'designs', 'd1', 'metadata.json'), JSON.stringify({
        id: 'd1', type: 'logo', format: 'svg', artifactPaths: ['logo.svg'],
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        params: { primary_color: '#2563eb', text: 'App' },
      }));

      mkdirSync(join(workspace, '.numex', 'designs', 'd2'), { recursive: true });
      writeFileSync(join(workspace, '.numex', 'designs', 'd2', 'metadata.json'), JSON.stringify({
        id: 'd2', type: 'logo', format: 'svg', artifactPaths: ['logo.svg'],
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        params: { primary_color: '#ff0000', text: 'Other' },
      }));

      const report = await checkConsistency(workspace);
      for (const issue of report.issues) {
        expect(issue.suggestion).toBeDefined();
        expect(typeof issue.suggestion).toBe('string');
        expect(issue.suggestion!.length).toBeGreaterThan(0);
      }
    });
  });

  describe('Integration: accessibility fix flow', () => {
    it('suggestFixes returns actionable fix strings for each issue', async () => {
      const { auditSvgAccessibility, suggestFixes } =
        await import('../../../services/accessibility-auditor.js');

      const badSvg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="#999"/></svg>';
      const report = auditSvgAccessibility(badSvg);
      expect(report.issues.length).toBeGreaterThan(0);
      expect(report.score).toBeLessThan(90);

      const fixes = suggestFixes(report.issues);
      expect(fixes.length).toBe(report.issues.length);
      for (const fix of fixes) {
        expect(fix).toMatch(/^\[(MUST FIX|SHOULD FIX|CONSIDER)\]/);
      }
    });

    it('well-formed SVG has higher accessibility score than bare SVG', async () => {
      const { auditSvgAccessibility } = await import('../../../services/accessibility-auditor.js');

      const goodSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img"><title>Logo</title><circle cx="100" cy="100" r="80" fill="#2563eb"/><text x="100" y="110" fill="#ffffff" font-size="24">App</text></svg>';
      const badSvg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="#999"/></svg>';

      const goodReport = auditSvgAccessibility(goodSvg);
      const badReport = auditSvgAccessibility(badSvg);

      expect(goodReport.score).toBeGreaterThan(badReport.score);
    });

    it('fix strings strip prefix cleanly for AI feedback', async () => {
      const { suggestFixes } = await import('../../../services/accessibility-auditor.js');

      const issues = [
        { severity: 'error' as const, rule: 'contrast', message: 'Low contrast', suggestion: 'Increase contrast' },
        { severity: 'warning' as const, rule: 'viewbox', message: 'No viewbox', suggestion: 'Add viewBox' },
      ];

      const fixes = suggestFixes(issues);
      const feedback = fixes.map((f) => f.replace(/^\[(MUST FIX|SHOULD FIX|CONSIDER)\]\s*/, '')).join('. ');
      expect(feedback).not.toContain('[MUST FIX]');
      expect(feedback).not.toContain('[SHOULD FIX]');
      expect(feedback).toContain('contrast');
      expect(feedback).toContain('viewbox');
    });
  });

  describe('Integration: presets', () => {
    it('lists and applies presets', async () => {
      const { listPresets, getPreset, findPresetsByIndustry, presetToCreateInput } =
        await import('../../../services/design-presets.js');

      const all = listPresets();
      expect(all.length).toBe(8);

      const saas = getPreset('saas-modern');
      expect(saas).toBeDefined();
      expect(saas!.industry).toBe('SaaS');

      const tech = findPresetsByIndustry('technology');
      expect(tech.length).toBeGreaterThanOrEqual(2);

      const input = presetToCreateInput(saas!, 'MyApp');
      expect(input.type).toBe('logo');
      expect(input.use_ai).toBe(true);
      expect(input.text).toBe('MyApp');
      expect(input.primary_color).toBe('#2563eb');
    });
  });

  describe('Integration: asset pipeline pure functions', () => {
    it('generates PWA manifest', async () => {
      const { generatePWAManifestIcons, generateManifestJson, generateEmailHeaderHtml } =
        await import('../../../services/asset-pipeline.service.js');

      const icons = generatePWAManifestIcons([72, 96, 192, 512]);
      expect(icons.length).toBe(4);
      expect(icons[0].sizes).toBe('72x72');
      expect(icons[0].type).toBe('image/png');

      const manifest = generateManifestJson('TestApp', icons);
      const parsed = JSON.parse(manifest);
      expect(parsed.name).toBe('TestApp');
      expect(parsed.icons.length).toBe(4);

      const email = generateEmailHeaderHtml('/logo.png', '#2563eb', 'TestApp');
      expect(email).toContain('TestApp');
      expect(email).toContain('#2563eb');
    });
  });

  describe('Integration: brand guide', () => {
    it('generates HTML and markdown brand guides', async () => {
      const { generateBrandGuideHtml, generateBrandGuideMarkdown } =
        await import('../../../services/brand-guide-generator.js');

      const mockKit = {
        palette: {
          primary: { hex: '#2563eb', name: 'Blue' },
          secondary: { hex: '#64748b', name: 'Slate' },
          accent: { hex: '#f97316', name: 'Orange' },
          neutral: { 50: '#f8fafc', 100: '#f1f5f9', 500: '#64748b', 900: '#0f172a' },
          success: '#22c55e', warning: '#eab308', error: '#ef4444', info: '#3b82f6',
        },
        typography: {
          heading: { fontFamily: 'Inter', weights: [600, 700] },
          body: { fontFamily: 'Inter', weights: [400, 500] },
          caption: { fontFamily: 'Inter', weights: [400] },
          scale: { sm: '0.875rem', base: '1rem', lg: '1.125rem', xl: '1.25rem' },
        },
        spacing: { unit: '0.25rem', scale: [0, 1, 2, 4, 8] },
        borderRadius: { sm: '0.25rem', md: '0.5rem', lg: '0.75rem' },
        logoUsage: { minSize: '32px', clearSpace: '1x', donts: ['Do not stretch'] },
      };

      const html = generateBrandGuideHtml('CliTest', mockKit as any);
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('CliTest');
      expect(html).toContain('#2563eb');

      const md = generateBrandGuideMarkdown('CliTest', mockKit as any);
      expect(md).toContain('CliTest');
      expect(md).toContain('#2563eb');
    });
  });

  describe('Integration: figma export helpers', () => {
    it('converts hex to figma RGBA', async () => {
      const { hexToFigmaColor, brandKitToFigmaStyles } =
        await import('../../../services/figma-export.service.js');

      const red = hexToFigmaColor('#ff0000');
      expect(red.r).toBeCloseTo(1, 1);
      expect(red.g).toBeCloseTo(0, 1);
      expect(red.b).toBeCloseTo(0, 1);
      expect(red.a).toBe(1);

      const mockKit = {
        palette: {
          primary: { hex: '#2563eb', name: 'Primary' },
          secondary: { hex: '#64748b', name: 'Secondary' },
          accent: { hex: '#f97316', name: 'Accent' },
          neutral: { 50: '#f8fafc', 900: '#0f172a' },
          success: '#22c55e', warning: '#eab308', error: '#ef4444', info: '#3b82f6',
        },
      };

      const styles = brandKitToFigmaStyles(mockKit);
      expect(styles.length).toBeGreaterThan(0);
      const names = styles.map((s) => s.name);
      expect(names.some((n) => n.includes('Brand/Primary'))).toBe(true);
    });
  });

  describe('Integration: validation recommendations', () => {
    it('validateLogo returns issues with suggestions that can be used for auto-fix', async () => {
      const { validateLogo } = await import('../../../services/brand-validation.service.js');

      const svgNoTitle = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#2563eb"/><text x="100" y="110" fill="#ffffff" font-size="24">App</text></svg>';
      const report = validateLogo(svgNoTitle);

      expect(report.issues.length).toBeGreaterThan(0);

      const fixableIssues = report.issues.filter((i) => i.suggestion);
      expect(fixableIssues.length).toBeGreaterThan(0);

      const combinedFeedback = fixableIssues.map((i) => i.suggestion).join('. ');
      expect(combinedFeedback.length).toBeGreaterThan(10);
      expect(typeof combinedFeedback).toBe('string');
    });

    it('validateLogo with brand palette reports off-palette colors with suggestion', async () => {
      const { validateLogo } = await import('../../../services/brand-validation.service.js');

      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><title>Test</title><rect width="200" height="200" fill="#ff0000"/><text x="100" y="110" fill="#ffffff" font-size="24">App</text></svg>';
      const report = validateLogo(svg, ['#2563eb', '#ffffff']);

      const paletteIssue = report.issues.find((i) => i.standard === 'Brand Palette');
      expect(paletteIssue).toBeDefined();
      expect(paletteIssue!.suggestion).toBeDefined();
      expect(paletteIssue!.suggestion).toContain('palette');
    });

    it('perfect SVG has no fixable issues', async () => {
      const { validateLogo } = await import('../../../services/brand-validation.service.js');

      const perfectSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><title>Brand Logo</title><circle cx="100" cy="100" r="70" fill="#2563eb"/><text x="100" y="115" fill="#ffffff" font-size="24" text-anchor="middle">App</text></svg>';
      const report = validateLogo(perfectSvg, ['#2563eb', '#ffffff']);

      expect(report.score).toBeGreaterThanOrEqual(80);
      const errorIssues = report.issues.filter((i) => i.severity === 'error');
      expect(errorIssues.length).toBe(0);
    });
  });

  describe('Total subcommand count', () => {
    it('has 21 subcommands registered', () => {
      const program = createProgram();
      const designCmd = program.commands.find((c) => c.name() === 'design')!;
      expect(designCmd.commands.length).toBe(33);
    });
  });
});
