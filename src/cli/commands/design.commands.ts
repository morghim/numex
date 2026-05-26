/**
 * Design CLI Commands
 * AI-powered design tools: logos, branding, UI components, accessibility, and more.
 */

import { Command } from 'commander';
import * as fs from 'fs/promises';
import * as path from 'path';
import { designService } from '../../services/design.service.js';
import { generateLogoVariations } from '../../services/design-variations.service.js';
import { getHistory, revertToVersion } from '../../services/design-versioning.service.js';
import { exportDesign } from '../../services/design-export.js';
import { addAnimationToSvg, wrapSvgInHtmlPreview } from '../../services/animation-generator.js';
import {
  auditSvgAccessibility,
  auditBrandKitAccessibility,
  suggestFixes,
} from '../../services/accessibility-auditor.js';
import { checkConsistency, getDesignPalette } from '../../services/consistency-engine.js';
import {
  generateHarmoniousPalette,
  checkContrast,
  generateNeutralScale,
} from '../../services/color-intelligence.service.js';
import {
  listPresets,
  getPreset,
  presetToCreateInput,
} from '../../services/design-presets.js';
import { runAssetPipeline } from '../../services/asset-pipeline.service.js';
import {
  generateBrandGuideHtml,
  generateBrandGuideMarkdown,
} from '../../services/brand-guide-generator.js';
import { generateDesignSystem, DEFAULT_COMPONENTS } from '../../services/design-system-generator.js';
import { hexToFigmaColor, brandKitToFigmaStyles, exportToFigma } from '../../services/figma-export.service.js';
import { detectProjectSizes, autoExportDesign, detectConflicts } from '../../services/auto-export.service.js';
import { scanBrandAssets } from '../../services/brand-scanner.service.js';
import { extractTheme } from '../../services/theme-extractor.service.js';
import { collectWorkspaceContext } from '../../services/design-context.service.js';
import { validateLogo, validateBrandKit, categorizeIssues, buildEnrichedFeedback } from '../../services/brand-validation.service.js';
import { generateLogoVariants } from '../../services/logo-variants.service.js';
import { generateDarkPalette, generateDarkModeCss } from '../../services/dark-mode.service.js';
import { refineAILogo, generateMultiConcept, generateDesignRationale } from '../../services/ai-logo-generator.js';
import { recommendFontPairings, listFontPairings, fontPairingToCSS } from '../../services/font-pairing.service.js';
import { generateLockups } from '../../services/logo-lockups.service.js';
import { generateMockups } from '../../services/mockup-generator.service.js';
import { getIndustryProfile, calculateWeightedScore } from '../../services/industry-scoring.service.js';
import { BRAND_ARCHETYPES } from '../../services/design-prompts.js';
import type { AnimationType } from '../../services/animation-generator.js';
import { resolveWorkspace } from '../utils/workspace.js';
import {
  formatSuccess,
  formatError,
  formatInfo,
  formatSection,
  formatJSON,
  formatTable,
} from '../utils/output.js';

export function registerDesignCommands(program: Command): void {
  const designCmd = program
    .command('design')
    .description('AI-powered design tools (logos, branding, UI, accessibility)')
    .alias('d');

  // ─── design create ───
  designCmd
    .command('create')
    .description('Create a new design (logo, branding, or UI component)')
    .requiredOption('--type <type>', 'Design type: logo, branding, ui')
    .option('--text <text>', 'Brand name / text for the logo')
    .option('--style <style>', 'Style: minimalist, bold, playful, corporate, geometric, organic, retro')
    .option('--industry <industry>', 'Industry context for AI generation')
    .option('--mood <mood>', 'Mood/tone: professional, friendly, energetic, calming, trustworthy')
    .option('--complexity <complexity>', 'Logo complexity: simple-icon, wordmark, icon+text, monogram')
    .option('--primary-color <color>', 'Primary color (hex)')
    .option('--secondary-color <color>', 'Secondary color (hex)')
    .option('--width <n>', 'Canvas width in px', '200')
    .option('--height <n>', 'Canvas height in px', '200')
    .option('--ai', 'Use AI generation', false)
    .option('--preset <preset>', 'Apply a preset by ID (use "design presets" to list)')
    .option('--tone <tone>', 'Brand tone (for branding type)')
    .option('--audience <audience>', 'Target audience (for branding type)')
    .option('--component <type>', 'Component type (for ui type): button, card, input, form, modal, navigation, hero, footer')
    .option('--framework <fw>', 'Framework: react, vue, nextjs, svelte, html')
    .option('--css <css>', 'CSS framework: tailwind, css-modules, plain')
    .option('--description <desc>', 'Component description (for ui type)')
    .option('--id <id>', 'Custom design ID')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        let input: Record<string, unknown> = { type: opts.type };

        if (opts.preset) {
          const preset = getPreset(opts.preset);
          if (!preset) {
            formatError(`Unknown preset: ${opts.preset}. Use "design presets" to list available presets.`);
            process.exit(1);
          }
          input = { ...presetToCreateInput(preset, opts.text), ...input };
        }

        if (opts.id) input.id = opts.id;
        if (opts.text) input.text = opts.text;
        if (opts.style) input.style = opts.style;
        if (opts.industry) input.industry = opts.industry;
        if (opts.mood) input.mood = opts.mood;
        if (opts.complexity) input.complexity = opts.complexity;
        if (opts.primaryColor) input.primary_color = opts.primaryColor;
        if (opts.secondaryColor) input.secondary_color = opts.secondaryColor;
        if (opts.width) input.width = parseInt(opts.width, 10);
        if (opts.height) input.height = parseInt(opts.height, 10);
        if (opts.ai) input.use_ai = true;
        if (opts.tone) input.tone = opts.tone;
        if (opts.audience) input.audience = opts.audience;
        if (opts.component) input.component_type = opts.component;
        if (opts.framework) input.framework = opts.framework;
        if (opts.css) input.css_framework = opts.css;
        if (opts.description) input.component_description = opts.description;

        const meta = await designService.create(workspace, input as any);
        formatSuccess(`Design created: ${meta.id}`);
        formatInfo(`Type: ${meta.type} | Format: ${meta.format} | Generated by: ${meta.generatedBy}`);
        formatInfo(`Artifacts: ${meta.artifactPaths.join(', ')}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design list ───
  designCmd
    .command('list')
    .description('List all designs in workspace')
    .alias('ls')
    .option('--type <type>', 'Filter by type: logo, branding, ui')
    .option('--limit <n>', 'Max results', '50')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const designs = await designService.list(workspace, opts.type, parseInt(opts.limit, 10));

        if (opts.json) {
          formatJSON(designs);
          return;
        }

        if (!designs.length) {
          formatInfo('No designs found. Create one with: design create --type logo --ai');
          return;
        }

        formatSection(`Designs (${designs.length})`);
        formatTable(
          designs.map((d) => ({
            ID: d.id,
            Type: d.type,
            Format: d.format,
            'Generated By': d.generatedBy ?? 'template',
            Updated: new Date(d.updatedAt).toLocaleString(),
          })),
          ['ID', 'Type', 'Format', 'Generated By', 'Updated']
        );
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design get ───
  designCmd
    .command('get <id>')
    .description('Show design metadata and artifacts')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const meta = await designService.get(workspace, id);
        if (!meta) {
          formatError(`Design not found: ${id}`);
          process.exit(1);
        }

        if (opts.json) {
          formatJSON(meta);
          return;
        }

        formatSection(`Design: ${meta.id}`);
        console.log(`  Type:         ${meta.type}`);
        console.log(`  Format:       ${meta.format}`);
        console.log(`  Generated by: ${meta.generatedBy ?? 'template'}`);
        console.log(`  Created:      ${meta.createdAt}`);
        console.log(`  Updated:      ${meta.updatedAt}`);
        console.log(`  Artifacts:    ${meta.artifactPaths.join(', ')}`);
        if (meta.params) {
          console.log(`  Params:       ${JSON.stringify(meta.params)}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design delete ───
  designCmd
    .command('delete <id>')
    .description('Delete a design and all its artifacts')
    .alias('rm')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        await designService.delete(workspace, id);
        formatSuccess(`Design deleted: ${id}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design refine ───
  designCmd
    .command('refine <id>')
    .description('Refine an existing logo design with AI feedback')
    .requiredOption('--feedback <text>', 'Refinement feedback (e.g. "make it more colorful")')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const result = await designService.update(workspace, id, { feedback: opts.feedback });
        if (!result) {
          formatError(`Design not found: ${id}`);
          process.exit(1);
        }
        formatSuccess(`Design refined: ${result.id} (by ${result.generatedBy})`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design review ───
  designCmd
    .command('review <id>')
    .description('Get an AI-powered design critique')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const review = await designService.review(workspace, id);

        if (opts.json) {
          formatJSON(review);
          return;
        }

        formatSection(`Design Review: ${id}`);
        console.log(`  Score:        ${review.overallScore}/10`);
        console.log(`  Summary:      ${review.summary}`);
        console.log(`  Strengths:    ${review.strengths.join('; ')}`);
        console.log(`  Improvements: ${review.improvements.join('; ')}`);
        console.log(`  Accessibility: contrast ${review.accessibility.contrastPass ? 'PASS' : 'FAIL'} — ${review.accessibility.notes}`);
        if (review.suggestions.length) {
          console.log(`  Suggestions:  ${review.suggestions.join('; ')}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design variations ───
  designCmd
    .command('variations')
    .description('Generate 3-5 logo variations')
    .option('--text <text>', 'Brand name')
    .option('--style <style>', 'Style')
    .option('--industry <industry>', 'Industry')
    .option('--mood <mood>', 'Mood')
    .option('--count <n>', 'Number of variations (2-5)', '3')
    .option('--primary-color <color>', 'Primary color')
    .option('--secondary-color <color>', 'Secondary color')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const count = Math.max(2, Math.min(parseInt(opts.count, 10), 5));
        const result = await generateLogoVariations(workspace, {
          text: opts.text,
          style: opts.style,
          industry: opts.industry,
          mood: opts.mood,
          primary_color: opts.primaryColor,
          secondary_color: opts.secondaryColor,
          count,
        });
        formatSuccess(`Generated ${result.total} logo variations`);
        for (const v of result.variations) {
          formatInfo(`  Variation ${v.index}: ${v.generatedBy} (${v.svg.length} bytes)`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design history ───
  designCmd
    .command('history <id>')
    .description('Show version history of a design')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const history = await getHistory(workspace, id);

        if (opts.json) {
          formatJSON(history);
          return;
        }

        formatSection(`Version History: ${id}`);
        if (!history.versions.length) {
          formatInfo('No version history found.');
          return;
        }
        console.log(`  Current version: ${history.currentVersion}`);
        for (const v of history.versions) {
          console.log(`  v${v.version} — ${v.timestamp} (${v.generatedBy}) [${v.artifactPaths.join(', ')}]`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design revert ───
  designCmd
    .command('revert <id>')
    .description('Revert a design to a previous version')
    .requiredOption('--version <n>', 'Version number to revert to')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const version = parseInt(opts.version, 10);
        const result = await revertToVersion(workspace, id, version);
        formatSuccess(`Reverted design ${id} to version ${result.version}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design export ───
  designCmd
    .command('export <id>')
    .description('Export a design to PNG, ICO, favicon set, or social media image')
    .requiredOption('--format <format>', 'Export format: png, ico, favicon-set, social-media')
    .option('--width <n>', 'Width in px (for png)', '512')
    .option('--height <n>', 'Height in px (for png)', '512')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const result = await exportDesign(workspace, id, {
          format: opts.format,
          width: parseInt(opts.width, 10),
          height: parseInt(opts.height, 10),
        });
        formatSuccess(`Exported design: ${result.designId}`);
        formatInfo(`Files: ${result.exportedFiles.join(', ')}`);
        formatInfo(`Location: ${result.exportDir}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design animate ───
  designCmd
    .command('animate <id>')
    .description('Add CSS animation to an SVG design')
    .requiredOption('--animation <type>', 'Animation: fade-in, draw-path, bounce, rotate, pulse, scale-in')
    .option('--duration <s>', 'Duration in seconds', '1')
    .option('--delay <s>', 'Delay in seconds', '0')
    .option('--repeat <mode>', 'Repeat: once, infinite', 'once')
    .option('--preview', 'Generate HTML preview file')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const meta = await designService.get(workspace, id);
        if (!meta) {
          formatError(`Design not found: ${id}`);
          process.exit(1);
        }

        const svgFile = meta.artifactPaths.find((p) => p.endsWith('.svg'));
        if (!svgFile) {
          formatError(`Design ${id} has no SVG artifact`);
          process.exit(1);
        }

        const designDir = path.join(workspace, '.numex', 'designs', id);
        const svgPath = path.join(designDir, svgFile);
        const svg = await fs.readFile(svgPath, 'utf-8');

        const animated = addAnimationToSvg(svg, {
          type: opts.animation as AnimationType,
          duration: parseFloat(opts.duration),
          delay: parseFloat(opts.delay),
          repeat: opts.repeat as 'once' | 'infinite',
        });

        const animatedPath = path.join(designDir, `animated-${svgFile}`);
        await fs.writeFile(animatedPath, animated, 'utf-8');
        formatSuccess(`Animated SVG saved: animated-${svgFile}`);

        if (opts.preview) {
          const html = wrapSvgInHtmlPreview(animated, `${id} — ${opts.animation}`);
          const previewPath = path.join(designDir, 'preview.html');
          await fs.writeFile(previewPath, html, 'utf-8');
          formatInfo(`Preview: ${previewPath}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design audit ───
  designCmd
    .command('audit <id>')
    .description('Run WCAG accessibility audit on a design')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const meta = await designService.get(workspace, id);
        if (!meta) {
          formatError(`Design not found: ${id}`);
          process.exit(1);
        }

        const designDir = path.join(workspace, '.numex', 'designs', id);

        if (meta.type === 'branding') {
          const kitPath = path.join(designDir, 'brand-kit.json');
          const kit = JSON.parse(await fs.readFile(kitPath, 'utf-8'));
          const report = auditBrandKitAccessibility(kit);
          if (opts.json) { formatJSON(report); return; }
          printAuditReport(id, report);
          return;
        }

        const svgFile = meta.artifactPaths.find((p) => p.endsWith('.svg'));
        if (!svgFile) {
          formatError(`Design ${id} has no SVG artifact to audit`);
          process.exit(1);
        }

        const svg = await fs.readFile(path.join(designDir, svgFile), 'utf-8');
        const report = auditSvgAccessibility(svg);
        if (opts.json) { formatJSON(report); return; }
        printAuditReport(id, report);

        if (report.issues.length) {
          const fixes = suggestFixes(report.issues);
          formatSection('Suggested Fixes');
          fixes.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design consistency ───
  designCmd
    .command('consistency')
    .description('Check cross-design consistency across all workspace designs')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const report = await checkConsistency(workspace);

        if (opts.json) {
          formatJSON(report);
          return;
        }

        formatSection('Design Consistency Report');
        console.log(`  Total designs: ${report.totalDesigns}`);
        console.log(`  Score:         ${report.score}/100`);
        console.log(`  Colors OK:     ${report.colorConsistency ? 'YES' : 'NO'}`);
        console.log(`  Summary:       ${report.summary}`);
        if (report.issues.length) {
          console.log('  Issues:');
          for (const issue of report.issues) {
            console.log(`    [${issue.severity}] ${issue.designId}: ${issue.message}`);
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design palette ───
  designCmd
    .command('palette')
    .description('Generate a harmonious color palette')
    .option('--base <color>', 'Base color (hex)', '#2563eb')
    .option('--harmony <type>', 'Harmony: complementary, analogous, triadic, split-complementary, tetradic', 'complementary')
    .option('--count <n>', 'Number of colors', '5')
    .option('--neutral', 'Also generate a neutral scale')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      try {
        const result = generateHarmoniousPalette({
          baseColor: opts.base,
          harmony: opts.harmony,
          count: parseInt(opts.count, 10),
        });

        if (opts.json) {
          const output: any = { ...result };
          if (opts.neutral) {
            output.neutralScale = generateNeutralScale();
          }
          formatJSON(output);
          return;
        }

        formatSection('Color Palette');
        console.log(`  Harmony: ${result.harmony}`);
        console.log('  Colors:');
        for (const c of result.colors) {
          console.log(`    ${c.hex}  ${c.name}`);
        }
        if (result.contrastPairs.length) {
          console.log('  Contrast pairs:');
          for (const p of result.contrastPairs) {
            const aa = p.wcagAA ? 'AA' : '--';
            const aaa = p.wcagAAA ? 'AAA' : '---';
            console.log(`    ${p.fg} / ${p.bg} → ${p.ratio}:1 [${aa}] [${aaa}]`);
          }
        }
        if (opts.neutral) {
          const neutrals = generateNeutralScale();
          console.log('  Neutral scale:');
          for (const [key, hex] of Object.entries(neutrals)) {
            console.log(`    ${key}: ${hex}`);
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design contrast ───
  designCmd
    .command('contrast <fg> <bg>')
    .description('Check WCAG contrast ratio between two colors')
    .action(async (fg, bg) => {
      try {
        const result = checkContrast(fg, bg);
        formatSection('Contrast Check');
        console.log(`  Foreground: ${fg}`);
        console.log(`  Background: ${bg}`);
        console.log(`  Ratio:      ${result.ratio}:1`);
        console.log(`  WCAG AA:    ${result.wcagAA ? 'PASS' : 'FAIL'}`);
        console.log(`  WCAG AAA:   ${result.wcagAAA ? 'PASS' : 'FAIL'}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design presets ───
  designCmd
    .command('presets')
    .description('List available design presets')
    .option('--industry <industry>', 'Filter by industry')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      try {
        const presets = opts.industry
          ? (await import('../../services/design-presets.js')).findPresetsByIndustry(opts.industry)
          : listPresets();

        if (opts.json) {
          formatJSON(presets);
          return;
        }

        formatSection('Design Presets');
        if (!presets.length) {
          formatInfo('No presets found for that industry.');
          return;
        }
        formatTable(
          presets.map((p) => ({
            ID: p.id,
            Name: p.name,
            Industry: p.industry,
            Style: p.style,
            Mood: p.mood,
            Primary: p.colors.primary,
          })),
          ['ID', 'Name', 'Industry', 'Style', 'Mood', 'Primary']
        );
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design brand-guide ───
  designCmd
    .command('brand-guide <id>')
    .description('Generate HTML/Markdown brand guidelines from a branding design')
    .option('--format <fmt>', 'Output format: html, markdown, both', 'both')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const meta = await designService.get(workspace, id);
        if (!meta) {
          formatError(`Design not found: ${id}`);
          process.exit(1);
        }

        const designDir = path.join(workspace, '.numex', 'designs', id);
        const kitPath = path.join(designDir, 'brand-kit.json');
        let brandKit;
        try {
          brandKit = JSON.parse(await fs.readFile(kitPath, 'utf-8'));
        } catch {
          formatError(`No brand-kit.json found for design ${id}. Create a branding design first.`);
          process.exit(1);
        }

        const projectName = meta.params?.text as string || 'Project';
        let logoSvg: string | undefined;
        const svgFile = meta.artifactPaths.find((p) => p.endsWith('.svg'));
        if (svgFile) {
          try { logoSvg = await fs.readFile(path.join(designDir, svgFile), 'utf-8'); } catch { /* no logo */ }
        }

        const files: string[] = [];
        if (opts.format === 'html' || opts.format === 'both') {
          const html = generateBrandGuideHtml(projectName, brandKit, logoSvg);
          await fs.writeFile(path.join(designDir, 'brand-guide.html'), html, 'utf-8');
          files.push('brand-guide.html');
        }
        if (opts.format === 'markdown' || opts.format === 'both') {
          const md = generateBrandGuideMarkdown(projectName, brandKit);
          await fs.writeFile(path.join(designDir, 'brand-guide.md'), md, 'utf-8');
          files.push('brand-guide.md');
        }
        formatSuccess(`Brand guide generated: ${files.join(', ')}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design system ───
  designCmd
    .command('system <id>')
    .description('Generate a complete design system (brand kit + component library)')
    .option('--components <list>', `Components to generate (comma-separated). Default: ${DEFAULT_COMPONENTS.join(',')}`)
    .option('--industry <industry>', 'Industry context')
    .option('--tone <tone>', 'Brand tone')
    .option('--audience <audience>', 'Target audience')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const components = opts.components ? opts.components.split(',').map((c: string) => c.trim()) : undefined;
        const result = await generateDesignSystem(workspace, id, {
          industry: opts.industry,
          tone: opts.tone,
          audience: opts.audience,
          components,
        });
        formatSuccess(`Design system generated: ${result.totalFiles} files`);
        formatInfo(`Brand kit: ${result.outputDir}/brand-kit.json`);
        formatInfo(`Components: ${result.components.map((c) => c.filename).join(', ')}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design pipeline ───
  designCmd
    .command('pipeline <id>')
    .description('Run asset pipeline (PWA manifest, social media, email header)')
    .option('--pwa', 'Generate PWA manifest icons', false)
    .option('--social', 'Generate social media dimensions', false)
    .option('--email', 'Generate email header template', false)
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const result = await runAssetPipeline(workspace, {
          designId: id,
          includePWA: opts.pwa,
          includeSocial: opts.social,
          includeEmail: opts.email,
        });
        formatSuccess(`Asset pipeline complete for ${result.designId}`);
        formatInfo(`Generated files: ${result.files.join(', ')}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design colors ───
  designCmd
    .command('colors')
    .description('Show all colors used across workspace designs')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const palette = await getDesignPalette(workspace);

        if (opts.json) {
          formatJSON(palette);
          return;
        }

        formatSection('Workspace Design Colors');
        if (!palette.colors.length) {
          formatInfo('No colors found across designs.');
          return;
        }
        for (const color of palette.colors) {
          const sources = palette.sources[color];
          console.log(`  ${color} — used in: ${sources.join(', ')}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design figma ───
  designCmd
    .command('figma <id>')
    .description('Export brand kit colors to Figma')
    .requiredOption('--token <token>', 'Figma personal access token')
    .option('--project-name <name>', 'Project name for Figma file', 'Design System')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const designDir = path.join(workspace, '.numex', 'designs', id);
        const kitPath = path.join(designDir, 'brand-kit.json');
        let brandKit;
        try {
          brandKit = JSON.parse(await fs.readFile(kitPath, 'utf-8'));
        } catch {
          formatError(`No brand-kit.json found for design ${id}.`);
          process.exit(1);
        }

        const result = await exportToFigma(brandKit, {
          accessToken: opts.token,
          projectName: opts.projectName,
        });

        if (result.success) {
          formatSuccess(`Exported to Figma: ${result.colorsCreated} color styles`);
          if (result.fileUrl) formatInfo(`File: ${result.fileUrl}`);
        } else {
          formatError(`Figma export failed: ${result.error}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design auto-export ───
  designCmd
    .command('auto-export <id>')
    .description('Detect all image sizes your project needs and export the logo to every size (transparent background)')
    .option('--social', 'Also include social media sizes (OG, Twitter, LinkedIn, GitHub)')
    .option('--output <dir>', 'Custom output directory (relative to workspace)')
    .option('--detect-only', 'Only detect sizes, do not generate images')
    .option('--force', 'Overwrite existing files without prompting')
    .option('--no-overwrite', 'Skip existing files instead of overwriting')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id, opts) => {
      try {
        const workspace = resolveWorkspace(opts);

        if (opts.detectOnly) {
          const sizes = await detectProjectSizes(workspace);
          if (opts.json) {
            formatJSON(sizes);
            return;
          }
          formatSection(`Detected image sizes (${sizes.length})`);
          const grouped = new Map<string, typeof sizes>();
          for (const s of sizes) {
            const list = grouped.get(s.source) ?? [];
            list.push(s);
            grouped.set(s.source, list);
          }
          for (const [source, list] of grouped) {
            console.log(`  [${source}]`);
            for (const s of list) {
              console.log(`    ${s.width}x${s.height}  ${s.name}`);
            }
          }
          return;
        }

        const overwrite = opts.force ? true : (opts.overwrite !== false);

        const result = await autoExportDesign(workspace, id, {
          includeSocial: opts.social,
          outputDir: opts.output,
          overwrite,
        });

        if (opts.json) {
          formatJSON(result);
          return;
        }

        formatSuccess(`Auto-exported ${result.totalFiles} files for design ${result.designId}`);
        formatInfo(`Detected from: ${result.sources.join(', ')}`);
        formatInfo(`Output: ${result.outputDir}`);

        if (result.conflicts.length > 0 && !overwrite) {
          console.log(`\n  Conflicts (${result.conflicts.length} files already existed):`);
          for (const c of result.conflicts) {
            const modified = c.modifiedAt ? ` (modified ${c.modifiedAt.toLocaleDateString()})` : '';
            console.log(`    SKIPPED  ${c.relativePath}${modified}`);
          }
          formatInfo('Use --force to overwrite existing files');
        } else if (result.conflicts.length > 0) {
          console.log(`\n  Overwrote ${result.conflicts.length} existing file(s)`);
        }

        formatSection('Generated files');
        for (const f of result.files) {
          const skipped = result.skipped.includes(f.name) ? ' [skipped]' : '';
          if (f.width === 0) {
            console.log(`  ${f.name}  (original SVG)${skipped}`);
          } else {
            console.log(`  ${f.name}  ${f.width}x${f.height}${skipped}`);
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design detect-sizes ───
  designCmd
    .command('detect-sizes')
    .description('Detect all image sizes your project needs (without exporting)')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const sizes = await detectProjectSizes(workspace);

        if (opts.json) {
          formatJSON(sizes);
          return;
        }

        formatSection(`Detected image sizes (${sizes.length})`);
        formatTable(
          sizes.map((s) => ({
            Size: `${s.width}x${s.height}`,
            Name: s.name,
            Source: s.source,
          })),
          ['Size', 'Name', 'Source']
        );
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design scan ───
  designCmd
    .command('scan')
    .description('Scan workspace for existing brand assets (logos, favicons, brand images) and extract colors')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const result = await scanBrandAssets(workspace);

        if (opts.json) {
          formatJSON(result);
          return;
        }

        if (result.assets.length === 0) {
          formatInfo('No brand assets found in workspace.');
          formatInfo('Common locations scanned: public/, src/assets/, assets/, static/, root');
          return;
        }

        formatSection(`Brand Assets Found (${result.assets.length})`);
        for (const asset of result.assets) {
          const colors = asset.colors.length ? `  colors: ${asset.colors.join(', ')}` : '';
          const size = asset.sizeBytes > 1024 ? `${(asset.sizeBytes / 1024).toFixed(1)}KB` : `${asset.sizeBytes}B`;
          console.log(`  ${asset.relativePath}  (${asset.format}, ${size})${colors}`);
        }

        if (result.dominantColors.length) {
          formatSection('Dominant Colors');
          console.log(`  ${result.dominantColors.join('  ')}`);
        }

        formatInfo(`Logo: ${result.hasLogo ? 'YES' : 'NO'}  |  Favicon: ${result.hasFavicon ? 'YES' : 'NO'}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design import ───
  designCmd
    .command('import <file>')
    .description('Import an existing logo image (PNG/JPG/WebP/SVG), convert to SVG via AI, validate, and suggest improvements')
    .option('--enhance', 'Start an AI refinement loop after import', false)
    .option('--export', 'Auto-export to all platform sizes after import', false)
    .option('--json', 'Output analysis as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (file, opts) => {
      try {
        const { importLogo, analyzeImage, generateSuggestions } = await import('../../services/logo-import.service.js');
        const workspace = resolveWorkspace(opts);

        console.log('\n  Analyzing image...\n');
        const analysis = await analyzeImage(
          path.isAbsolute(file) ? file : path.resolve(workspace, file)
        );

        formatSection('Image Analysis');
        console.log(`  File:       ${path.basename(file)}`);
        console.log(`  Format:     ${analysis.format}`);
        console.log(`  Size:       ${analysis.width}x${analysis.height}px (${Math.round(analysis.sizeBytes / 1024)}KB)`);
        console.log(`  Transparent: ${analysis.hasTransparency ? 'yes' : 'no'}`);
        if (analysis.dominantColors.length) {
          console.log(`  Colors:     ${analysis.dominantColors.join('  ')}`);
        }
        console.log('');

        if (opts.json) {
          formatJSON(analysis);
          return;
        }

        // Import: analyze + convert to SVG
        console.log(analysis.isAlreadySvg
          ? '  Logo is already SVG — validating...\n'
          : '  Converting to SVG via AI agent...\n');

        const result = await importLogo(workspace, file);

        // Save the imported SVG as a design
        const designId = `imported-${Date.now()}`;
        const designDir = path.join(workspace, '.numex', 'designs', designId);
        await fs.mkdir(designDir, { recursive: true });
        await fs.writeFile(path.join(designDir, 'logo.svg'), result.svg);

        const metadata = {
          id: designId,
          type: 'logo',
          format: 'svg',
          generatedBy: result.generatedBy,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          artifactPaths: ['logo.svg'],
          params: {
            importedFrom: file,
            originalFormat: analysis.format,
            originalSize: `${analysis.width}x${analysis.height}`,
            dominantColors: analysis.dominantColors,
          },
        };
        await fs.writeFile(path.join(designDir, 'metadata.json'), JSON.stringify(metadata, null, 2));

        formatSuccess(`Imported as design: ${designId}`);
        formatInfo(`Path: .numex/designs/${designId}/`);

        // Show validation
        formatSection('Brand Validation');
        console.log(`  Score: ${result.validation.score}/100  (${result.validation.passed}/${result.validation.totalChecks} passed)`);
        console.log(`  ${result.validation.summary}`);
        if (result.validation.issues.length) {
          for (const issue of result.validation.issues.slice(0, 5)) {
            const icon = issue.severity === 'error' ? 'x' : issue.severity === 'warning' ? '!' : 'i';
            console.log(`  [${icon}] ${issue.standard}: ${issue.message}`);
          }
        }

        // Show suggestions
        if (result.suggestions.length) {
          formatSection('Enhancement Suggestions');
          for (let i = 0; i < Math.min(result.suggestions.length, 8); i++) {
            console.log(`  ${i + 1}. ${result.suggestions[i]}`);
          }
        }

        // --enhance: AI refinement loop
        if (opts.enhance) {
          const inquirer = (await import('inquirer')).default;
          let currentSvg = result.svg;
          let currentReport = result.validation;
          let satisfied = false;
          let autoFixAttempts = 0;
          const MAX_AUTO_FIX = 3;

          while (!satisfied) {
            const { fixable, structural } = categorizeIssues(currentReport.issues);
            const { action } = await inquirer.prompt([{
              type: 'list',
              name: 'action',
              message: `Logo score: ${currentReport.score}/100. What would you like to do?`,
              choices: [
                { name: 'Approve this logo', value: 'approve' },
                ...(fixable.length > 0 ? [{ name: `Show recommendations & auto-fix (${fixable.length} fixable issues)`, value: 'recommend' }] : []),
                { name: 'Refine with AI feedback', value: 'refine' },
                { name: 'Exit', value: 'exit' },
              ],
            }]);

            if (action === 'approve' || action === 'exit') {
              satisfied = true;
            } else if (action === 'recommend') {
              formatSection('Fixable Issues');
              for (let ri = 0; ri < fixable.length; ri++) {
                const issue = fixable[ri];
                const icon = issue.severity === 'error' ? 'x' : issue.severity === 'warning' ? '!' : 'i';
                console.log(`  ${ri + 1}. [${icon}] ${issue.standard} — ${issue.message}`);
                console.log(`     Fix: ${issue.suggestion}`);
              }

              if (structural.length > 0) {
                formatSection('Structural Issues (need regeneration)');
                for (const si of structural) {
                  const sicon = si.severity === 'error' ? 'x' : si.severity === 'warning' ? '!' : 'i';
                  console.log(`  [${sicon}] ${si.standard} — ${si.message}`);
                  console.log(`     → Re-import with different settings to fix this`);
                }
              }

              if (autoFixAttempts >= MAX_AUTO_FIX) {
                formatInfo(`Auto-fix limit reached (${MAX_AUTO_FIX} attempts). Try manual refinement.`);
              } else {
                const { autoFix } = await inquirer.prompt([{
                  type: 'confirm',
                  name: 'autoFix',
                  message: `Apply ${fixable.length} fixable recommendations via AI? (attempt ${autoFixAttempts + 1}/${MAX_AUTO_FIX})`,
                  default: true,
                }]);

                if (autoFix) {
                  autoFixAttempts++;
                  const enrichedFeedback = buildEnrichedFeedback(fixable, currentSvg);

                  console.log('\n  Applying recommendations...\n');
                  const prevSvg = currentSvg;
                  const oldScore = currentReport.score;
                  try {
                    const refinedResult = await refineAILogo(workspace, currentSvg, enrichedFeedback);
                    currentSvg = refinedResult.svg;
                    await fs.writeFile(path.join(designDir, 'logo.svg'), currentSvg);
                    currentReport = validateLogo(currentSvg);

                    if (currentReport.score < oldScore) {
                      formatError(`Score dropped: ${currentReport.score}/100 (was ${oldScore}/100) — rolling back`);
                      currentSvg = prevSvg;
                      await fs.writeFile(path.join(designDir, 'logo.svg'), currentSvg);
                      currentReport = validateLogo(currentSvg);
                    } else {
                      formatSuccess(`Auto-fixed — new score: ${currentReport.score}/100 (was ${oldScore}/100)`);
                      console.log(`  ${currentReport.summary}`);
                      if (currentReport.issues.length > 0) {
                        for (const ni of currentReport.issues.slice(0, 5)) {
                          const nicon = ni.severity === 'error' ? 'x' : ni.severity === 'warning' ? '!' : 'i';
                          console.log(`  [${nicon}] ${ni.standard} — ${ni.message}`);
                        }
                      }
                    }
                  } catch (err) {
                    formatError(`Auto-fix failed: ${err instanceof Error ? err.message : String(err)}`);
                  }
                }
              }
            } else if (action === 'refine') {
              const { feedback } = await inquirer.prompt([{
                type: 'input',
                name: 'feedback',
                message: 'Describe what to change:',
              }]);

              console.log('\n  Refining...\n');
              try {
                const refinedResult = await refineAILogo(workspace, currentSvg, feedback);
                currentSvg = refinedResult.svg;
                await fs.writeFile(path.join(designDir, 'logo.svg'), currentSvg);
                currentReport = validateLogo(currentSvg);
                formatSuccess(`Refined — new score: ${currentReport.score}/100`);
                console.log(`  ${currentReport.summary}`);
              } catch (err) {
                formatError(`Refinement failed: ${err instanceof Error ? err.message : String(err)}`);
              }
            }
          }
        }

        // --export: auto-export to all sizes
        if (opts.export) {
          console.log('\n  Exporting to all platform sizes...\n');
          const exportResult = await autoExportDesign(workspace, designId, { includeSocial: true });
          formatSuccess(`Exported ${exportResult.totalFiles} files to ${exportResult.outputDir}`);
        }

        console.log('');
        formatInfo(`Next steps:`);
        console.log(`  design refine ${designId} --feedback "make it more modern"`);
        console.log(`  design validate ${designId}`);
        console.log(`  design auto-export ${designId}`);
        console.log(`  design variants ${designId}`);

      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design theme ───
  designCmd
    .command('theme')
    .description('Extract theme colors from CSS, SCSS, JS theme files, and manifest branding')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const result = await extractTheme(workspace);

        if (opts.json) {
          formatJSON(result);
          return;
        }

        if (result.colors.length === 0 && !result.manifest.themeColor) {
          formatInfo('No theme colors or manifest branding found in workspace.');
          return;
        }

        if (result.colors.length) {
          formatSection(`Theme Colors (${result.colors.length})`);
          const grouped = new Map<string, typeof result.colors>();
          for (const c of result.colors) {
            const list = grouped.get(c.source) ?? [];
            list.push(c);
            grouped.set(c.source, list);
          }
          for (const [source, colors] of grouped) {
            console.log(`  [${source}]`);
            for (const c of colors) {
              console.log(`    ${c.name}: ${c.value}`);
            }
          }
        }

        if (result.manifest.themeColor || result.manifest.appName) {
          formatSection('Manifest Branding');
          if (result.manifest.appName) console.log(`  App name:    ${result.manifest.appName}`);
          if (result.manifest.themeColor) console.log(`  Theme color: ${result.manifest.themeColor}`);
          if (result.manifest.backgroundColor) console.log(`  Background:  ${result.manifest.backgroundColor}`);
          if (result.manifest.existingFavicons.length) {
            console.log(`  Icons:       ${result.manifest.existingFavicons.length} defined`);
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design analyze ───
  designCmd
    .command('analyze')
    .description('Full workspace analysis: brand assets, theme colors, manifest, tech stack, and existing designs')
    .option('--json', 'Output as JSON')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const workspace = resolveWorkspace(opts);
        const ctx = await collectWorkspaceContext(workspace);

        if (opts.json) {
          formatJSON(ctx);
          return;
        }

        formatSection('Workspace Analysis');

        console.log(`  Project:      ${ctx.projectName}`);
        if (ctx.description) console.log(`  Description:  ${ctx.description.slice(0, 80)}`);
        console.log(`  Industry:     ${ctx.industry}`);
        console.log(`  Framework:    ${ctx.framework}`);
        console.log(`  CSS:          ${ctx.cssFramework}`);
        if (ctx.techStack.length) console.log(`  Tech stack:   ${ctx.techStack.join(', ')}`);

        if (ctx.brandAssets.length) {
          formatSection(`Brand Assets (${ctx.brandAssets.length})`);
          for (const a of ctx.brandAssets) {
            const colors = a.colors.length ? `  ${a.colors.slice(0, 4).join(', ')}` : '';
            console.log(`  ${a.relativePath}  (${a.format})${colors}`);
          }
        } else {
          formatSection('Brand Assets');
          console.log('  No existing brand assets found');
        }

        if (ctx.themeColors.length) {
          formatSection(`Theme Colors (${ctx.themeColors.length})`);
          for (const c of ctx.themeColors.slice(0, 10)) {
            console.log(`  ${c.name}: ${c.value}  (${c.source})`);
          }
        }

        if (ctx.manifestBranding.themeColor || ctx.manifestBranding.appName) {
          formatSection('Manifest');
          if (ctx.manifestBranding.appName) console.log(`  App name:    ${ctx.manifestBranding.appName}`);
          if (ctx.manifestBranding.themeColor) console.log(`  Theme color: ${ctx.manifestBranding.themeColor}`);
          if (ctx.manifestBranding.backgroundColor) console.log(`  Background:  ${ctx.manifestBranding.backgroundColor}`);
          if (ctx.manifestBranding.existingFavicons.length) {
            console.log(`  Icons:       ${ctx.manifestBranding.existingFavicons.length} defined`);
          }
        }

        if (ctx.existingColors.length) {
          formatSection('All Brand Colors');
          console.log(`  ${ctx.existingColors.join('  ')}`);
        }

        if (ctx.existingDesigns.length) {
          formatSection(`Existing Designs (${ctx.existingDesigns.length})`);
          for (const d of ctx.existingDesigns) {
            console.log(`  ${d}`);
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design lockups ───
  designCmd
    .command('lockups <id>')
    .description('Generate logo lockups (horizontal, stacked, mark-only, wordmark)')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id: string, opts: any) => {
      try {
        const workspace = resolveWorkspace(opts.workspace);
        const meta = await designService.get(workspace, id);
        if (!meta) { formatError(`Design ${id} not found`); process.exit(1); }

        const svgFile = meta.artifactPaths.find((p: string) => p.endsWith('.svg'));
        if (!svgFile) { formatError(`Design ${id} has no SVG artifact`); process.exit(1); }

        const designDir = path.join(workspace, '.numex', 'designs', id);
        const svg = await fs.readFile(path.join(designDir, svgFile), 'utf-8');
        const brandName = (meta.params as any)?.text ?? 'Brand';
        const primaryColor = (meta.params as any)?.primary_color;
        const fontFamily = (meta.params as any)?.fontPairing?.heading;

        const lockups = generateLockups(svg, brandName, primaryColor, fontFamily);
        const lockupDir = path.join(designDir, 'lockups');
        await fs.mkdir(lockupDir, { recursive: true });

        for (const l of lockups) {
          await fs.writeFile(path.join(lockupDir, `logo-${l.type}.svg`), l.svg);
        }

        formatSuccess(`Generated ${lockups.length} lockups in ${lockupDir}`);
        for (const l of lockups) {
          console.log(`  ${l.type} (${l.width}x${l.height}): ${l.description}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design mockups ───
  designCmd
    .command('mockups <id>')
    .description('Generate application mockups (website, business card, app icon, social)')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (id: string, opts: any) => {
      try {
        const workspace = resolveWorkspace(opts.workspace);
        const meta = await designService.get(workspace, id);
        if (!meta) { formatError(`Design ${id} not found`); process.exit(1); }

        const svgFile = meta.artifactPaths.find((p: string) => p.endsWith('.svg'));
        if (!svgFile) { formatError(`Design ${id} has no SVG artifact`); process.exit(1); }

        const designDir = path.join(workspace, '.numex', 'designs', id);
        const svg = await fs.readFile(path.join(designDir, svgFile), 'utf-8');
        const brandName = (meta.params as any)?.text ?? 'Brand';
        const primaryColor = (meta.params as any)?.primary_color ?? '#2563eb';
        const mockFont = (meta.params as any)?.fontPairing?.heading;

        const mockups = generateMockups(svg, brandName, primaryColor, undefined, mockFont);
        const mockupDir = path.join(designDir, 'mockups');
        await fs.mkdir(mockupDir, { recursive: true });

        for (const m of mockups) {
          await fs.writeFile(path.join(mockupDir, `mockup-${m.type}.html`), m.html);
        }

        formatSuccess(`Generated ${mockups.length} mockups in ${mockupDir}`);
        for (const m of mockups) {
          console.log(`  ${m.type}: ${m.title}`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design fonts ───
  designCmd
    .command('fonts')
    .description('Recommend font pairings based on industry and mood')
    .option('--industry <industry>', 'Industry context', 'technology')
    .option('--mood <mood>', 'Design mood', 'professional')
    .option('--json', 'Output as JSON')
    .action(async (opts: any) => {
      try {
        const recommended = recommendFontPairings(opts.industry, opts.mood);

        if (opts.json) {
          formatJSON(recommended);
          return;
        }

        formatSection(`Font Pairings for ${opts.industry} (${opts.mood})`);
        for (const fp of recommended) {
          console.log(`\n  ${fp.name}`);
          console.log(`    Heading: ${fp.heading.fontFamily} (${fp.heading.weights.join(', ')})`);
          console.log(`    Body:    ${fp.body.fontFamily} (${fp.body.weights.join(', ')})`);
          console.log(`    Mood:    ${fp.mood.join(', ')}`);
          console.log(`    CSS:`);
          console.log(`    ${fontPairingToCSS(fp).split('\n').join('\n    ')}`);
        }

        console.log(`\n  All available: ${listFontPairings().length} pairings`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design concepts ───
  designCmd
    .command('concepts')
    .description('Generate 3 distinct logo concepts (icon+text, monogram, wordmark)')
    .option('-w, --workspace <path>', 'Workspace path')
    .option('--text <text>', 'Brand name')
    .option('--style <style>', 'Design style')
    .option('--archetype <archetype>', 'Brand archetype (hero, sage, creator, ruler, etc.)')
    .option('--primary-color <color>', 'Primary brand color')
    .action(async (opts: any) => {
      try {
        const workspace = resolveWorkspace(opts.workspace);
        console.log('\n  Generating 3 logo concepts...\n');

        const concepts = await generateMultiConcept(workspace, {
          text: opts.text,
          style: opts.style,
          archetype: opts.archetype,
          primary_color: opts.primaryColor,
        });

        const conceptDir = path.join(workspace, '.numex', 'concepts');
        await fs.mkdir(conceptDir, { recursive: true });

        for (let i = 0; i < concepts.length; i++) {
          const c = concepts[i];
          const filename = `concept-${i + 1}-${c.conceptName.toLowerCase().replace(/\s+/g, '-')}.svg`;
          await fs.writeFile(path.join(conceptDir, filename), c.svg);
          console.log(`  Concept ${i + 1}: ${c.conceptName} (${c.generatedBy})`);
          console.log(`    ${c.description}`);
          console.log(`    → ${path.join(conceptDir, filename)}\n`);
        }

        formatSuccess(`Generated ${concepts.length} concepts in ${conceptDir}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design rationale ───
  designCmd
    .command('rationale <id>')
    .description('Generate a professional design rationale/narrative for a logo')
    .option('-w, --workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (id: string, opts: any) => {
      try {
        const workspace = resolveWorkspace(opts.workspace);
        const meta = await designService.get(workspace, id);
        if (!meta) { formatError(`Design ${id} not found`); process.exit(1); }

        const svgFile = meta.artifactPaths.find((p: string) => p.endsWith('.svg'));
        if (!svgFile) { formatError(`Design ${id} has no SVG artifact`); process.exit(1); }

        const designDir = path.join(workspace, '.numex', 'designs', id);
        const svg = await fs.readFile(path.join(designDir, svgFile), 'utf-8');

        console.log('\n  Generating design rationale...\n');
        const rationale = await generateDesignRationale(workspace, svg, {
          style: (meta.params as any)?.style,
          industry: (meta.params as any)?.industry,
          archetype: (meta.params as any)?.archetype,
        });

        if (opts.json) {
          formatJSON(rationale);
        } else {
          formatSection('Design Rationale');
          console.log(`  Concept:       ${rationale.concept}`);
          console.log(`  Symbol:        ${rationale.symbolMeaning}`);
          console.log(`  Colors:        ${rationale.colorRationale}`);
          console.log(`  Typography:    ${rationale.typographyRationale}`);
          console.log(`  Construction:  ${rationale.constructionNotes}`);
          console.log(`  Applications:  ${rationale.applications}`);
          console.log(`  Brand Fit:     ${rationale.brandFit}`);
        }

        await fs.writeFile(path.join(designDir, 'rationale.json'), JSON.stringify(rationale, null, 2));
        formatSuccess('Rationale saved to rationale.json');
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // ─── design wizard ───
  designCmd
    .command('wizard')
    .description('Full visual identity wizard: guides you from discovery to export, step by step')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const inquirer = (await import('inquirer')).default;
        const workspace = resolveWorkspace(opts);

        interface WizardState {
          workspace: string;
          ctx: Awaited<ReturnType<typeof collectWorkspaceContext>>;
          primaryColor: string;
          secondaryColor: string;
          paletteResult?: Awaited<ReturnType<typeof generateHarmoniousPalette>>;
          darkPaletteResult?: Awaited<ReturnType<typeof generateDarkPalette>>;
          logoDesignId?: string;
          logoText?: string;
          archetype?: string;
          competitors?: string[];
          fontPairing?: { heading: string; body: string };
          brandKitId?: string;
          exportResult?: Awaited<ReturnType<typeof autoExportDesign>>;
          generatedFiles: string[];
          scores: { phase: string; score: number }[];
        }

        const phases = [
          { id: 'discovery', name: 'Discovery & Strategy', fn: phaseDiscovery },
          { id: 'strategy', name: 'Brand Archetype & Typography', fn: phaseStrategy },
          { id: 'palette', name: 'Color Palette', fn: phasePalette },
          { id: 'logo', name: 'Logo Design', fn: phaseLogo },
          { id: 'lockups', name: 'Logo Lockups', fn: phaseLockups },
          { id: 'variants', name: 'Logo Variants', fn: phaseVariants },
          { id: 'brandkit', name: 'Brand Kit', fn: phaseBrandKit },
          { id: 'mockups', name: 'Application Mockups', fn: phaseMockups },
          { id: 'export', name: 'Asset Export', fn: phaseExport },
          { id: 'audit', name: 'Quality Audit', fn: phaseAudit },
          { id: 'summary', name: 'Summary', fn: phaseSummary },
        ];

        console.log('\n  ╔══════════════════════════════════════════╗');
        console.log('  ║   Visual Identity Wizard                 ║');
        console.log('  ║   Build your brand from start to finish  ║');
        console.log('  ╚══════════════════════════════════════════╝\n');

        console.log('  Scanning workspace...\n');
        const ctx = await collectWorkspaceContext(workspace);

        const state: WizardState = {
          workspace,
          ctx,
          primaryColor: ctx.existingColors[0] ?? '#2563eb',
          secondaryColor: '#ffffff',
          generatedFiles: [],
          scores: [],
        };

        let phaseIndex = 0;
        while (phaseIndex < phases.length) {
          const phase = phases[phaseIndex];
          const progress = `[${phaseIndex + 1}/${phases.length}]`;

          console.log('');
          console.log(`  ── ${progress} ${phase.name} ${'─'.repeat(Math.max(0, 38 - phase.name.length - progress.length))}`);
          console.log('');

          await phase.fn(state, inquirer);

          if (phaseIndex < phases.length - 1) {
            const { nav } = await inquirer.prompt([{
              type: 'list',
              name: 'nav',
              message: `${phase.name} complete. What next?`,
              choices: [
                { name: `Continue to ${phases[phaseIndex + 1].name} →`, value: 'next' },
                { name: 'Repeat this phase', value: 'repeat' },
                ...(phaseIndex < phases.length - 2 ? [{ name: 'Skip to Export', value: 'skip-export' }] : []),
                { name: 'Skip to Summary & finish', value: 'skip-summary' },
                { name: 'Exit wizard', value: 'exit' },
              ],
            }]);

            if (nav === 'next') phaseIndex++;
            else if (nav === 'repeat') { /* stay */ }
            else if (nav === 'skip-export') phaseIndex = phases.findIndex((p) => p.id === 'export');
            else if (nav === 'skip-summary') phaseIndex = phases.findIndex((p) => p.id === 'summary');
            else break;
          } else {
            phaseIndex++;
          }
        }

        console.log('\n  Wizard complete.\n');

        // ── Phase Functions ──

        async function phaseDiscovery(s: WizardState, inq: any): Promise<void> {
          formatSection('Workspace Analysis');
          console.log(`  Project:     ${s.ctx.projectName}`);
          if (s.ctx.description) console.log(`  Description: ${s.ctx.description.slice(0, 80)}`);
          console.log(`  Framework:   ${s.ctx.framework}`);
          console.log(`  CSS:         ${s.ctx.cssFramework}`);
          console.log(`  Industry:    ${s.ctx.industry}`);

          if (s.ctx.brandAssets?.length) {
            console.log(`\n  Existing brand assets (${s.ctx.brandAssets.length}):`);
            for (const a of s.ctx.brandAssets.slice(0, 5)) {
              const colors = a.colors.length ? `  (${a.colors.slice(0, 3).join(', ')})` : '';
              console.log(`    ${a.relativePath}${colors}`);
            }
          }

          if (s.ctx.themeColors?.length) {
            console.log(`\n  Theme colors detected (${s.ctx.themeColors.length}):`);
            for (const c of s.ctx.themeColors.slice(0, 6)) {
              console.log(`    ${c.name}: ${c.value}`);
            }
          }

          const sizes = await detectProjectSizes(s.workspace);
          console.log(`\n  Platform image sizes needed: ${sizes.length}`);

          const { confirmIndustry } = await inq.prompt([{
            type: 'input',
            name: 'confirmIndustry',
            message: 'Confirm industry (or type a new one):',
            default: s.ctx.industry,
          }]);
          s.ctx.industry = confirmIndustry;

          const { brandName } = await inq.prompt([{
            type: 'input',
            name: 'brandName',
            message: 'Brand name for the logo:',
            default: s.ctx.projectName,
          }]);
          s.logoText = brandName;
        }

        async function phaseStrategy(s: WizardState, inq: any): Promise<void> {
          // Brand archetype selection
          const archetypeChoices = Object.entries(BRAND_ARCHETYPES).map(([key, val]) => ({
            name: `${key.charAt(0).toUpperCase() + key.slice(1)} — ${val.description}`,
            value: key,
          }));

          const { archetype } = await inq.prompt([{
            type: 'list',
            name: 'archetype',
            message: 'Brand archetype (strategic personality):',
            choices: [
              ...archetypeChoices,
              { name: 'Skip — no specific archetype', value: '' },
            ],
          }]);
          if (archetype) {
            s.archetype = archetype;
            const arch = BRAND_ARCHETYPES[archetype];
            formatInfo(`Visual traits: ${arch.visualTraits}`);
          }

          // Font pairing recommendation
          const recommended = recommendFontPairings(s.ctx.industry, s.archetype ?? 'professional');
          if (recommended.length > 0) {
            const fontChoices = recommended.map((fp) => ({
              name: `${fp.name}: ${fp.heading.fontFamily} + ${fp.body.fontFamily}`,
              value: fp.id,
            }));

            const { fontChoice } = await inq.prompt([{
              type: 'list',
              name: 'fontChoice',
              message: 'Typography pairing:',
              choices: [
                ...fontChoices,
                { name: 'Skip — use system fonts', value: '' },
              ],
            }]);

            if (fontChoice) {
              const allPairings = listFontPairings();
              const selected = allPairings.find((fp) => fp.id === fontChoice);
              if (selected) {
                s.fontPairing = {
                  heading: selected.heading.fontFamily,
                  body: selected.body.fontFamily,
                };
                formatInfo(`Heading: ${selected.heading.fontFamily}  |  Body: ${selected.body.fontFamily}`);
              }
            }
          }

          // Competitors
          const { hasCompetitors } = await inq.prompt([{
            type: 'confirm',
            name: 'hasCompetitors',
            message: 'Add competitor brands for differentiation?',
            default: false,
          }]);

          if (hasCompetitors) {
            const { competitors } = await inq.prompt([{
              type: 'input',
              name: 'competitors',
              message: 'Competitor names (comma-separated):',
              default: '',
            }]);
            const parsed = competitors.split(',').map((c: string) => c.trim()).filter(Boolean);
            if (parsed.length > 0) {
              s.competitors = parsed;
              formatInfo(`Will differentiate from: ${parsed.join(', ')}`);
            }
          }
        }

        async function phasePalette(s: WizardState, inq: any): Promise<void> {
          if (s.ctx.existingColors.length > 0) {
            console.log(`  Detected existing brand colors: ${s.ctx.existingColors.slice(0, 5).join(', ')}`);
            const { useExisting } = await inq.prompt([{
              type: 'confirm',
              name: 'useExisting',
              message: 'Use these as the base for your palette?',
              default: true,
            }]);
            if (useExisting) {
              s.primaryColor = s.ctx.existingColors[0];
            }
          }

          if (!s.ctx.existingColors.length || s.primaryColor === '#2563eb') {
            const { color } = await inq.prompt([{
              type: 'input',
              name: 'color',
              message: 'Primary brand color (hex):',
              default: s.primaryColor,
              validate: (v: string) => /^#[0-9a-fA-F]{6}$/.test(v) || 'Enter valid 6-digit hex (e.g. #2563eb)',
            }]);
            s.primaryColor = color;
          }

          const { harmony } = await inq.prompt([{
            type: 'list',
            name: 'harmony',
            message: 'Color harmony:',
            choices: [
              { name: 'Complementary (opposite colors)', value: 'complementary' },
              { name: 'Analogous (adjacent colors)', value: 'analogous' },
              { name: 'Triadic (3 evenly spaced)', value: 'triadic' },
              { name: 'Split-complementary', value: 'split-complementary' },
              { name: 'Tetradic (4 colors)', value: 'tetradic' },
            ],
          }]);

          const palette = generateHarmoniousPalette({
            baseColor: s.primaryColor,
            harmony,
            count: 5,
          });
          s.paletteResult = palette;
          s.secondaryColor = palette.colors[1]?.hex ?? '#ffffff';

          formatSection('Generated Palette');
          for (const c of palette.colors) {
            console.log(`    ${c.name}: ${c.hex}`);
          }

          console.log('\n  Contrast pairs (WCAG):');
          const goodPairs = palette.contrastPairs.filter((p) => p.wcagAA);
          const badPairs = palette.contrastPairs.filter((p) => !p.wcagAA);
          console.log(`    ${goodPairs.length} pairs pass AA  |  ${badPairs.length} pairs fail AA`);

          // Dark mode
          const { wantDark } = await inq.prompt([{
            type: 'confirm',
            name: 'wantDark',
            message: 'Generate dark mode palette?',
            default: true,
          }]);

          if (wantDark) {
            const darkResult = generateDarkPalette({
              primary: s.primaryColor,
              secondary: s.secondaryColor,
            });
            s.darkPaletteResult = darkResult;

            formatSection('Dark Mode Palette');
            console.log(`    Background:  ${darkResult.dark.background}`);
            console.log(`    Surface:     ${darkResult.dark.surface}`);
            console.log(`    Primary:     ${darkResult.dark.primary}`);
            console.log(`    Text:        ${darkResult.dark.text}`);

            const allPass = darkResult.contrastReport.every((r) => r.meetsAA);
            console.log(`\n    WCAG AA: ${allPass ? 'All pairs pass' : 'Some pairs below 4.5:1 — review needed'}`);
          }
        }

        async function phaseLogo(s: WizardState, inq: any): Promise<void> {
          const { style } = await inq.prompt([{
            type: 'list',
            name: 'style',
            message: 'Logo style:',
            choices: [
              { name: 'Minimal — clean, simple', value: 'minimal' },
              { name: 'Corporate — professional, trustworthy', value: 'corporate' },
              { name: 'Creative — artistic, unique', value: 'creative' },
              { name: 'Tech — modern, digital', value: 'tech' },
              { name: 'Playful — fun, approachable', value: 'playful' },
              { name: 'Luxury — elegant, premium', value: 'luxury' },
            ],
          }]);

          const { shape } = await inq.prompt([{
            type: 'list',
            name: 'shape',
            message: 'Logo shape:',
            choices: [
              { name: 'Circle', value: 'circle' },
              { name: 'Rounded square', value: 'rounded' },
              { name: 'Hexagon', value: 'hexagon' },
              { name: 'Shield', value: 'shield' },
              { name: 'Diamond', value: 'diamond' },
              { name: 'Square', value: 'square' },
            ],
          }]);

          const { useAI } = await inq.prompt([{
            type: 'list',
            name: 'useAI',
            message: 'Generation method:',
            choices: [
              { name: 'AI-powered (Cursor agent generates unique SVG)', value: true },
              { name: 'Template (deterministic, instant)', value: false },
            ],
          }]);

          if (!useAI && (s.archetype || s.fontPairing || s.competitors?.length)) {
            formatInfo('Note: Template mode does not use archetype, font pairing, or competitor inputs. Use AI-powered for full strategy integration.');
          }

          let aiMood = '';
          if (useAI) {
            const { mood } = await inq.prompt([{
              type: 'input',
              name: 'mood',
              message: 'Any specific instructions for the AI? (optional):',
              default: '',
            }]);
            aiMood = mood;
          }

          let satisfied = false;
          let autoFixAttempts = 0;
          const MAX_AUTO_FIX = 3;

          while (!satisfied) {
            console.log('\n  Generating logo...\n');

            const createInput: any = {
              type: 'logo' as const,
              text: s.logoText ?? s.ctx.projectName,
              shape,
              style,
              primary_color: s.primaryColor,
              secondary_color: s.secondaryColor,
              use_ai: useAI,
              ...(aiMood ? { mood: aiMood } : {}),
              ...(s.archetype ? { archetype: s.archetype } : {}),
              ...(s.competitors?.length ? { competitors: s.competitors } : {}),
              ...(s.fontPairing ? { fontPairing: s.fontPairing } : {}),
            };

            const meta = await designService.create(s.workspace, createInput);
            s.logoDesignId = meta.id;
            s.generatedFiles.push(`.numex/designs/${meta.id}/`);

            formatSuccess(`Logo created: ${meta.id}`);

            const svgPath = meta.artifactPaths.find((p: string) => p.endsWith('.svg'));
            if (svgPath) {
              const designDir = path.join(s.workspace, '.numex', 'designs', meta.id);
              let currentSvg = await fs.readFile(path.join(designDir, svgPath), 'utf-8');
              const paletteHexes = s.paletteResult?.colors.map((c) => c.hex);
              let report = validateLogo(currentSvg, paletteHexes);

              s.scores.push({ phase: 'Logo Validation (initial)', score: report.score });

              formatSection('Brand Validation');
              console.log(`  Score: ${report.score}/100  (${report.passed}/${report.totalChecks} checks passed)`);
              console.log(`  ${report.summary}`);
              if (report.issues.length > 0) {
                for (const issue of report.issues.slice(0, 5)) {
                  const icon = issue.severity === 'error' ? 'x' : issue.severity === 'warning' ? '!' : 'i';
                  console.log(`  [${icon}] ${issue.standard} — ${issue.message}`);
                }
              }

              const { fixable, structural } = categorizeIssues(report.issues);
              const { action } = await inq.prompt([{
                type: 'list',
                name: 'action',
                message: `Logo score: ${report.score}/100. What would you like to do?`,
                choices: [
                  { name: `Approve this logo (score: ${report.score}/100)`, value: 'approve' },
                  ...(fixable.length > 0 ? [{ name: `Show recommendations & auto-fix (${fixable.length} fixable issues)`, value: 'recommend' }] : []),
                  ...(useAI ? [{ name: 'Refine with feedback (AI)', value: 'refine' }] : []),
                  { name: 'Regenerate with same settings', value: 'regenerate' },
                  { name: 'Change style/shape and regenerate', value: 'restart' },
                ],
              }]);

              if (action === 'approve') {
                satisfied = true;
              } else if (action === 'recommend') {
                formatSection('Fixable Issues');
                for (let ri = 0; ri < fixable.length; ri++) {
                  const issue = fixable[ri];
                  const icon = issue.severity === 'error' ? 'x' : issue.severity === 'warning' ? '!' : 'i';
                  console.log(`  ${ri + 1}. [${icon}] ${issue.standard} — ${issue.message}`);
                  console.log(`     Fix: ${issue.suggestion}`);
                }

                if (structural.length > 0) {
                  formatSection('Structural Issues (need regeneration)');
                  for (const si of structural) {
                    const sicon = si.severity === 'error' ? 'x' : si.severity === 'warning' ? '!' : 'i';
                    console.log(`  [${sicon}] ${si.standard} — ${si.message}`);
                    console.log(`     → Use "Regenerate" or "Change style/shape" to fix this`);
                  }
                }

                if (autoFixAttempts >= MAX_AUTO_FIX) {
                  formatInfo(`Auto-fix limit reached (${MAX_AUTO_FIX} attempts). Try manual refinement or regenerate.`);
                } else {
                  const { autoFix } = await inq.prompt([{
                    type: 'confirm',
                    name: 'autoFix',
                    message: `Apply ${fixable.length} fixable recommendations via AI? (attempt ${autoFixAttempts + 1}/${MAX_AUTO_FIX})`,
                    default: true,
                  }]);

                  if (autoFix) {
                    autoFixAttempts++;
                    const enrichedFeedback = buildEnrichedFeedback(fixable, currentSvg, paletteHexes);

                    console.log('\n  Applying recommendations...\n');
                    const prevSvg = currentSvg;
                    const oldScore = report.score;
                    try {
                      const refinedResult = await refineAILogo(s.workspace, currentSvg, enrichedFeedback);
                      currentSvg = refinedResult.svg;
                      await fs.writeFile(path.join(designDir, svgPath), currentSvg);
                      report = validateLogo(currentSvg, paletteHexes);

                      if (report.score < oldScore) {
                        formatError(`Score dropped: ${report.score}/100 (was ${oldScore}/100) — rolling back`);
                        currentSvg = prevSvg;
                        await fs.writeFile(path.join(designDir, svgPath), currentSvg);
                        report = validateLogo(currentSvg, paletteHexes);
                      } else {
                        formatSuccess(`Auto-fixed — new score: ${report.score}/100 (was ${oldScore}/100)`);
                        console.log(`  ${report.summary}`);
                        if (report.issues.length > 0) {
                          for (const ni of report.issues.slice(0, 5)) {
                            const nicon = ni.severity === 'error' ? 'x' : ni.severity === 'warning' ? '!' : 'i';
                            console.log(`  [${nicon}] ${ni.standard} — ${ni.message}`);
                          }
                        }
                      }
                      s.scores[s.scores.length - 1].score = report.score;
                    } catch (err) {
                      formatError(`Auto-fix failed: ${err instanceof Error ? err.message : String(err)}`);
                    }
                  }
                }
              } else if (action === 'refine') {
                const { feedback } = await inq.prompt([{
                  type: 'input',
                  name: 'feedback',
                  message: 'Describe what to change:',
                }]);
                console.log('\n  Refining...\n');
                try {
                  const refinedResult = await refineAILogo(s.workspace, currentSvg, feedback);
                  currentSvg = refinedResult.svg;
                  await fs.writeFile(path.join(designDir, svgPath), currentSvg);
                  report = validateLogo(currentSvg, paletteHexes);
                  formatSuccess(`Refined logo — new score: ${report.score}/100`);
                  s.scores[s.scores.length - 1].score = report.score;
                } catch (err) {
                  formatError(`Refinement failed: ${err instanceof Error ? err.message : String(err)}`);
                }
              } else if (action === 'restart') {
                break;
              }
              // 'regenerate' loops back
            } else {
              satisfied = true;
            }
          }
        }

        async function phaseLockups(s: WizardState, inq: any): Promise<void> {
          if (!s.logoDesignId) {
            formatInfo('No logo created yet — skipping lockups.');
            return;
          }

          const svgPath = await getDesignSvgPath(s.workspace, s.logoDesignId);
          if (!svgPath) {
            formatInfo('Logo SVG not found — skipping lockups.');
            return;
          }

          const { wantLockups } = await inq.prompt([{
            type: 'confirm',
            name: 'wantLockups',
            message: 'Generate logo lockups (horizontal, stacked, mark-only, wordmark)?',
            default: true,
          }]);

          if (!wantLockups) return;

          const svgContent = await fs.readFile(svgPath, 'utf-8');
          const brandName = s.logoText ?? s.ctx.projectName;
          const headingFont = s.fontPairing?.heading;
          const lockups = generateLockups(svgContent, brandName, s.primaryColor, headingFont);

          const lockupDir = path.join(path.dirname(svgPath), 'lockups');
          await fs.mkdir(lockupDir, { recursive: true });

          for (const l of lockups) {
            const filename = `logo-${l.type}.svg`;
            await fs.writeFile(path.join(lockupDir, filename), l.svg);
            s.generatedFiles.push(`lockups/${filename}`);
          }

          formatSuccess(`Generated ${lockups.length} logo lockups`);
          for (const l of lockups) {
            console.log(`    ${l.type} (${l.width}x${l.height}): ${l.description}`);
          }
        }

        async function phaseVariants(s: WizardState, inq: any): Promise<void> {
          if (!s.logoDesignId) {
            formatInfo('No logo created yet — skipping variants.');
            return;
          }

          const svgPath = await getDesignSvgPath(s.workspace, s.logoDesignId);
          if (!svgPath) {
            formatInfo('Logo SVG not found — skipping variants.');
            return;
          }

          const { wantVariants } = await inq.prompt([{
            type: 'confirm',
            name: 'wantVariants',
            message: 'Generate logo variants (reversed, monochrome, grayscale, dark-mode, knockout)?',
            default: true,
          }]);

          if (!wantVariants) return;

          const svgContent = await fs.readFile(svgPath, 'utf-8');
          const darkBg = s.darkPaletteResult?.dark?.background;
          const variants = generateLogoVariants(svgContent, {
            ...(darkBg ? { darkBackground: darkBg } : {}),
          });

          const variantDir = path.join(path.dirname(svgPath), 'variants');
          await fs.mkdir(variantDir, { recursive: true });

          for (const v of variants) {
            const filename = `logo-${v.type}.svg`;
            await fs.writeFile(path.join(variantDir, filename), v.svg);
            s.generatedFiles.push(`variants/${filename}`);
          }

          formatSuccess(`Generated ${variants.length} logo variants`);
          for (const v of variants) {
            console.log(`    ${v.type}: ${v.useCase}`);
          }
        }

        async function phaseBrandKit(s: WizardState, inq: any): Promise<void> {
          const { wantKit } = await inq.prompt([{
            type: 'confirm',
            name: 'wantKit',
            message: 'Generate a complete brand kit (colors, typography, tokens, guidelines)?',
            default: true,
          }]);

          if (!wantKit) return;

          const { tone } = await inq.prompt([{
            type: 'list',
            name: 'tone',
            message: 'Brand tone:',
            choices: [
              { name: 'Professional', value: 'professional' },
              { name: 'Friendly', value: 'friendly' },
              { name: 'Bold', value: 'bold' },
              { name: 'Elegant', value: 'elegant' },
              { name: 'Technical', value: 'technical' },
              { name: 'Playful', value: 'playful' },
            ],
          }]);

          const { audience } = await inq.prompt([{
            type: 'input',
            name: 'audience',
            message: 'Target audience:',
            default: 'general',
          }]);

          console.log('\n  Generating brand kit...\n');
          const kit = await designService.create(s.workspace, {
            type: 'branding',
            text: s.logoText ?? s.ctx.projectName,
            primary_color: s.primaryColor,
            secondary_color: s.secondaryColor,
            tone,
            audience,
            industry: s.ctx.industry,
            ...(s.archetype ? { archetype: s.archetype } : {}),
            ...(s.fontPairing ? { fontPairing: s.fontPairing } : {}),
            ...(s.paletteResult ? { palette_colors: s.paletteResult.colors.map((c) => c.hex) } : {}),
          });
          s.brandKitId = kit.id;
          s.generatedFiles.push(`.numex/designs/${kit.id}/`);
          formatSuccess(`Brand kit created: ${kit.id}`);

          // Save font pairing CSS if selected in strategy phase
          if (s.fontPairing) {
            const allPairings = listFontPairings();
            const matchedPairing = allPairings.find(
              (fp) => fp.heading.fontFamily === s.fontPairing!.heading
            );
            if (matchedPairing) {
              const css = fontPairingToCSS(matchedPairing);
              const kitDir = path.join(s.workspace, '.numex', 'designs', kit.id);
              await fs.writeFile(path.join(kitDir, 'typography.css'), css);
              s.generatedFiles.push('typography.css');
              formatSuccess(`Typography CSS saved (${s.fontPairing.heading} + ${s.fontPairing.body})`);
            }
          }

          // Generate brand guide document
          const { wantGuide } = await inq.prompt([{
            type: 'confirm',
            name: 'wantGuide',
            message: 'Generate a brand guidelines document?',
            default: true,
          }]);

          if (wantGuide) {
            const { guideFormat } = await inq.prompt([{
              type: 'list',
              name: 'guideFormat',
              message: 'Guide format:',
              choices: [
                { name: 'HTML (visual, shareable)', value: 'html' },
                { name: 'Markdown (docs-friendly)', value: 'md' },
              ],
            }]);

            const guideDir = path.join(s.workspace, '.numex', 'designs', kit.id);
            const brandName = s.logoText ?? s.ctx.projectName;

            // Try to read the brand kit JSON from the design directory
            let brandKit: any = null;
            try {
              const jsonFile = kit.artifactPaths.find((p: string) => p.endsWith('.json') && p !== 'metadata.json');
              if (jsonFile) {
                const raw = await fs.readFile(path.join(guideDir, jsonFile), 'utf-8');
                brandKit = JSON.parse(raw);
              }
            } catch { /* brand kit JSON not available */ }

            if (brandKit) {
              if (guideFormat === 'html') {
                const html = generateBrandGuideHtml(brandName, brandKit);
                await fs.writeFile(path.join(guideDir, 'brand-guide.html'), html);
                s.generatedFiles.push('brand-guide.html');
                formatSuccess('Brand guide (HTML) generated');
              } else {
                const md = generateBrandGuideMarkdown(brandName, brandKit);
                await fs.writeFile(path.join(guideDir, 'brand-guide.md'), md);
                s.generatedFiles.push('brand-guide.md');
                formatSuccess('Brand guide (Markdown) generated');
              }
            } else {
              formatInfo('Brand kit JSON not found — guide generation skipped.');
            }
          }

          // Generate dark mode CSS
          if (s.darkPaletteResult) {
            const css = generateDarkModeCss(s.darkPaletteResult);
            const cssDir = path.join(s.workspace, '.numex', 'designs', kit.id);
            await fs.writeFile(path.join(cssDir, 'dark-mode.css'), css);
            s.generatedFiles.push('dark-mode.css');
            formatSuccess('Dark mode CSS tokens generated');
          }
        }

        async function phaseMockups(s: WizardState, inq: any): Promise<void> {
          if (!s.logoDesignId) {
            formatInfo('No logo created yet — skipping mockups.');
            return;
          }

          const svgPath = await getDesignSvgPath(s.workspace, s.logoDesignId);
          if (!svgPath) {
            formatInfo('Logo SVG not found — skipping mockups.');
            return;
          }

          const { wantMockups } = await inq.prompt([{
            type: 'confirm',
            name: 'wantMockups',
            message: 'Generate application mockups (website, business card, app icon, social)?',
            default: true,
          }]);

          if (!wantMockups) return;

          const svgContent = await fs.readFile(svgPath, 'utf-8');
          const brandName = s.logoText ?? s.ctx.projectName;
          const mockups = generateMockups(svgContent, brandName, s.primaryColor, s.secondaryColor, s.fontPairing?.heading);

          const mockupDir = path.join(path.dirname(svgPath), 'mockups');
          await fs.mkdir(mockupDir, { recursive: true });

          for (const m of mockups) {
            const filename = `mockup-${m.type}.html`;
            await fs.writeFile(path.join(mockupDir, filename), m.html);
            s.generatedFiles.push(`mockups/${filename}`);
          }

          formatSuccess(`Generated ${mockups.length} application mockups`);
          for (const m of mockups) {
            console.log(`    ${m.type} (${m.width}x${m.height}): ${m.title}`);
          }
        }

        async function phaseExport(s: WizardState, inq: any): Promise<void> {
          if (!s.logoDesignId) {
            formatInfo('No logo to export — skipping.');
            return;
          }

          const sizes = await detectProjectSizes(s.workspace);
          console.log(`  Detected ${sizes.length} image sizes needed for this project.\n`);

          const sourcesSummary = [...new Set(sizes.map((sz) => sz.source))];
          console.log(`  Sources: ${sourcesSummary.join(', ')}`);
          console.log('');

          const { includeSocial } = await inq.prompt([{
            type: 'confirm',
            name: 'includeSocial',
            message: 'Include social media images (OG, Twitter, LinkedIn, GitHub)?',
            default: true,
          }]);

          const { outputDir } = await inq.prompt([{
            type: 'input',
            name: 'outputDir',
            message: 'Output directory (relative to workspace):',
            default: '',
          }]);

          console.log('\n  Exporting all sizes...\n');

          const exportOpts: any = { includeSocial };
          if (outputDir) exportOpts.outputDir = outputDir;

          const result = await autoExportDesign(s.workspace, s.logoDesignId, exportOpts);
          s.exportResult = result;

          formatSuccess(`Exported ${result.totalFiles} files`);
          console.log(`  Output: ${result.outputDir}`);
          if (result.skipped.length) {
            formatInfo(`${result.skipped.length} file(s) skipped (already exist)`);
          }
          s.generatedFiles.push(`${result.outputDir}/ (${result.totalFiles} files)`);
        }

        async function phaseAudit(s: WizardState, inq: any): Promise<void> {
          console.log('  Running quality checks...\n');

          // Logo validation
          if (s.logoDesignId) {
            const svgPath = await getDesignSvgPath(s.workspace, s.logoDesignId);
            if (svgPath) {
              const svg = await fs.readFile(svgPath, 'utf-8');
              const paletteHexes = s.paletteResult?.colors.map((c) => c.hex);
              const logoReport = validateLogo(svg, paletteHexes);

              formatSection('Logo Compliance');
              console.log(`  Score: ${logoReport.score}/100  |  Standards: ${logoReport.standards.join(', ')}`);
              console.log(`  ${logoReport.summary}`);
              if (logoReport.issues.length) {
                for (const issue of logoReport.issues.slice(0, 5)) {
                  const icon = issue.severity === 'error' ? 'x' : issue.severity === 'warning' ? '!' : 'i';
                  console.log(`  [${icon}] ${issue.standard}: ${issue.message}`);
                }
              }
              s.scores.push({ phase: 'Final Logo Audit', score: logoReport.score });

              // Industry-weighted scoring
              const weighted = calculateWeightedScore(logoReport, s.ctx.industry);
              const profile = getIndustryProfile(s.ctx.industry);
              formatSection(`Industry Score (${profile.name})`);
              console.log(`  Weighted: ${weighted.percentage}%  |  Profile: ${weighted.profile}`);
              console.log(`  ${profile.description}`);
              s.scores.push({ phase: `Industry (${profile.name})`, score: weighted.percentage });
            }
          }

          // ── Consistency check with interactive fix ──
          try {
            let consistency = await checkConsistency(s.workspace);
            formatSection('Consistency');
            console.log(`  Score: ${consistency.score}/100  |  Issues: ${consistency.issues.length}`);
            if (consistency.issues.length) {
              for (const issue of consistency.issues) {
                const icon = issue.severity === 'error' ? 'x' : issue.severity === 'warning' ? '!' : 'i';
                console.log(`  [${icon}] ${issue.designId}: ${issue.message}`);
                if (issue.suggestion) console.log(`      Fix: ${issue.suggestion}`);
              }
            }

            if (consistency.score < 80 && consistency.issues.length > 0) {
              const divergentIds = new Set<string>();
              for (const issue of consistency.issues) {
                if (issue.designId && issue.designId !== s.logoDesignId && issue.designId !== s.brandKitId) {
                  divergentIds.add(issue.designId);
                }
              }

              const choices: { name: string; value: string }[] = [
                { name: 'Skip — keep all designs as-is', value: 'skip' },
              ];

              if (divergentIds.size > 0) {
                choices.unshift({
                  name: `Clean up ${divergentIds.size} older/divergent design(s) to restore consistency`,
                  value: 'cleanup',
                });
              }

              const { consistencyAction } = await inq.prompt([{
                type: 'list',
                name: 'consistencyAction',
                message: `Consistency score is ${consistency.score}/100. What would you like to do?`,
                choices,
              }]);

              if (consistencyAction === 'cleanup') {
                const idList = Array.from(divergentIds);

                const { confirmCleanup } = await inq.prompt([{
                  type: 'checkbox',
                  name: 'confirmCleanup',
                  message: 'Select designs to remove:',
                  choices: idList.map((id) => {
                    const relatedIssues = consistency.issues.filter((i) => i.designId === id);
                    const desc = relatedIssues.map((i) => i.message).join('; ');
                    return { name: `${id} — ${desc}`, value: id, checked: true };
                  }),
                }]);

                if (confirmCleanup.length > 0) {
                  for (const id of confirmCleanup) {
                    await designService.delete(s.workspace, id);
                    formatInfo(`Removed design: ${id}`);
                  }

                  consistency = await checkConsistency(s.workspace);
                  formatSuccess(`Consistency after cleanup: ${consistency.score}/100`);
                }
              }
            }

            s.scores.push({ phase: 'Consistency', score: consistency.score });
          } catch {
            console.log('  Consistency check skipped (no designs found).');
          }

          // ── Accessibility audit with interactive fix ──
          if (s.logoDesignId) {
            try {
              const svgPath = await getDesignSvgPath(s.workspace, s.logoDesignId);
              if (svgPath) {
                let currentSvg = await fs.readFile(svgPath, 'utf-8');
                let accessReport = auditSvgAccessibility(currentSvg);
                formatSection('Accessibility');
                console.log(`  Score: ${accessReport.score}/100  |  Passed: ${accessReport.passed}/${accessReport.totalChecks}`);
                console.log(`  ${accessReport.summary}`);

                if (accessReport.issues.length) {
                  for (const issue of accessReport.issues) {
                    const icon = issue.severity === 'error' ? 'x' : issue.severity === 'warning' ? '!' : 'i';
                    console.log(`  [${icon}] ${issue.rule}: ${issue.message}`);
                    if (issue.suggestion) console.log(`      Fix: ${issue.suggestion}`);
                  }
                }

                const MAX_A11Y_FIX = 3;
                let a11yAttempts = 0;

                if (accessReport.score < 90 && accessReport.issues.length > 0) {
                  const fixes = suggestFixes(accessReport.issues);

                  const { fixA11y } = await inq.prompt([{
                    type: 'list',
                    name: 'fixA11y',
                    message: `Accessibility score is ${accessReport.score}/100. What would you like to do?`,
                    choices: [
                      { name: `Auto-fix ${accessReport.issues.length} issue(s) via AI`, value: 'autofix' },
                      { name: 'Skip — keep current accessibility level', value: 'skip' },
                    ],
                  }]);

                  if (fixA11y === 'autofix') {
                    while (a11yAttempts < MAX_A11Y_FIX && accessReport.score < 90 && accessReport.issues.length > 0) {
                      a11yAttempts++;
                      const feedback = suggestFixes(accessReport.issues)
                        .map((f) => f.replace(/^\[(MUST FIX|SHOULD FIX|CONSIDER)\]\s*/, ''))
                        .join('. ');

                      console.log(`\n  Applying accessibility fixes (attempt ${a11yAttempts}/${MAX_A11Y_FIX})...\n`);

                      try {
                        const prevScore = accessReport.score;
                        const refined = await refineAILogo(s.workspace, currentSvg, `Fix accessibility issues: ${feedback}`);
                        const newReport = auditSvgAccessibility(refined.svg);

                        if (newReport.score < prevScore) {
                          formatInfo(`Fix lowered score (${newReport.score} < ${prevScore}) — reverting.`);
                        } else {
                          currentSvg = refined.svg;
                          await fs.writeFile(svgPath, currentSvg);
                          accessReport = newReport;
                          formatSuccess(`Accessibility: ${accessReport.score}/100 (was ${prevScore})`);
                        }

                        if (accessReport.score >= 90) {
                          formatSuccess('Accessibility target (90+) reached!');
                          break;
                        }
                      } catch (err) {
                        formatError(`Accessibility fix failed: ${err instanceof Error ? err.message : String(err)}`);
                        break;
                      }
                    }

                    if (a11yAttempts >= MAX_A11Y_FIX && accessReport.score < 90) {
                      formatInfo(`Auto-fix limit reached (${MAX_A11Y_FIX} attempts). Current score: ${accessReport.score}/100.`);
                      formatInfo('Use "design refine" for manual accessibility improvements.');
                    }
                  }
                }

                s.scores.push({ phase: 'Accessibility', score: accessReport.score });

                // Re-validate logo compliance if accessibility fixes changed the SVG
                if (a11yAttempts > 0) {
                  const paletteHexes = s.paletteResult?.colors.map((c) => c.hex);
                  const recheck = validateLogo(currentSvg, paletteHexes);
                  const prevAudit = s.scores.find((sc) => sc.phase === 'Final Logo Audit');
                  if (prevAudit && prevAudit.score !== recheck.score) {
                    prevAudit.score = recheck.score;
                    formatInfo(`Logo compliance re-checked after fixes: ${recheck.score}/100`);
                  }
                }
              }
            } catch {
              console.log('  Accessibility audit skipped.');
            }
          }
        }

        async function phaseSummary(s: WizardState, _inq: any): Promise<void> {
          formatSection('Visual Identity — Summary');

          console.log(`  Brand:    ${s.logoText ?? s.ctx.projectName}`);
          if (s.archetype) console.log(`  Archetype: ${s.archetype}`);
          console.log(`  Primary:  ${s.primaryColor}`);
          if (s.secondaryColor !== '#ffffff') console.log(`  Secondary: ${s.secondaryColor}`);

          if (s.paletteResult && s.paletteResult.colors.length > 2) {
            const extra = s.paletteResult.colors.slice(2).map((c) => c.hex).join(', ');
            console.log(`  Palette:  ${extra}`);
          }

          if (s.fontPairing) {
            console.log(`  Fonts:    ${s.fontPairing.heading} (heading) / ${s.fontPairing.body} (body)`);
          }
          console.log('');

          if (s.generatedFiles.length) {
            console.log('  Generated files:');
            for (const f of s.generatedFiles) {
              console.log(`    ${f}`);
            }
            console.log('');
          }

          if (s.exportResult) {
            console.log(`  Export: ${s.exportResult.totalFiles} files → ${s.exportResult.outputDir}`);
            if (s.exportResult.skipped.length) {
              console.log(`  Skipped: ${s.exportResult.skipped.length} file(s) (already existed)`);
            }
            console.log('');
          }

          if (s.scores.length) {
            console.log('  Quality scores:');
            for (const sc of s.scores) {
              const bar = sc.score >= 80 ? 'PASS' : sc.score >= 60 ? 'WARN' : 'FAIL';
              console.log(`    ${sc.phase}: ${sc.score}/100 [${bar}]`);
            }
            const avg = Math.round(s.scores.reduce((sum, sc) => sum + sc.score, 0) / s.scores.length);
            console.log(`\n  Overall: ${avg}/100`);
          }

          console.log('\n  Next steps:');
          console.log('    - Review generated files in .numex/designs/');
          if (s.darkPaletteResult) console.log('    - Integrate dark-mode.css into your project');
          if (s.fontPairing) console.log('    - Add Google Fonts import for typography.css');
          console.log('    - Use `design validate` to re-check after manual edits');
          console.log('    - Use `design refine` to iterate on the logo with AI');
        }

        async function getDesignSvgPath(ws: string, designId: string): Promise<string | null> {
          const meta = await designService.get(ws, designId);
          if (!meta) return null;
          const svgFile = meta.artifactPaths.find((p: string) => p.endsWith('.svg'));
          if (!svgFile) return null;
          return path.join(ws, '.numex', 'designs', designId, svgFile);
        }

      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}

function printAuditReport(id: string, report: any): void {
  formatSection(`Accessibility Audit: ${id}`);
  console.log(`  Score:    ${report.score}/100`);
  console.log(`  Checks:   ${report.passed}/${report.totalChecks} passed, ${report.failed} failed, ${report.warnings} warnings`);
  console.log(`  Summary:  ${report.summary}`);
  if (report.issues.length) {
    console.log('  Issues:');
    for (const issue of report.issues) {
      const icon = issue.severity === 'error' ? 'x' : issue.severity === 'warning' ? '!' : 'i';
      console.log(`    [${icon}] ${issue.rule}: ${issue.message}`);
    }
  }
  if (report.contrastResults?.length) {
    console.log('  Contrast:');
    for (const cr of report.contrastResults) {
      const status = cr.wcagAA ? 'PASS' : 'FAIL';
      console.log(`    ${cr.foreground} / ${cr.background} → ${cr.ratio}:1 [${status}]`);
    }
  }
}
