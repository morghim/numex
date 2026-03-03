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

  // ─── design wizard ───
  designCmd
    .command('wizard')
    .description('Interactive wizard: analyzes your workspace and guides you through creating the perfect design')
    .option('-w, --workspace <path>', 'Workspace path')
    .action(async (opts) => {
      try {
        const inquirer = (await import('inquirer')).default;
        const workspace = resolveWorkspace(opts);

        console.log('\n  Scanning workspace...\n');

        const ctx = await collectWorkspaceContext(workspace);
        const sizes = await detectProjectSizes(workspace);

        formatSection('Workspace Analysis');
        console.log(`  Project:     ${ctx.projectName}`);
        if (ctx.description) console.log(`  Description: ${ctx.description.slice(0, 60)}`);
        console.log(`  Framework:   ${ctx.framework}`);
        console.log(`  Industry:    ${ctx.industry}`);

        if (ctx.brandAssets.length) {
          console.log(`\n  Existing brand assets:`);
          for (const a of ctx.brandAssets.slice(0, 5)) {
            const colors = a.colors.length ? `  (${a.colors.slice(0, 3).join(', ')})` : '';
            console.log(`    ${a.relativePath}${colors}`);
          }
        }

        if (ctx.themeColors.length) {
          console.log(`\n  Theme colors detected:`);
          for (const c of ctx.themeColors.slice(0, 6)) {
            console.log(`    ${c.name}: ${c.value}`);
          }
        }

        console.log(`\n  Image sizes needed: ${sizes.length}`);
        console.log('');

        const { action } = await inquirer.prompt([{
          type: 'list',
          name: 'action',
          message: 'What would you like to do?',
          choices: [
            { name: 'Create a new logo (AI-powered)', value: 'create-ai' },
            { name: 'Create a new logo (template)', value: 'create-template' },
            ...(ctx.brandAssets.length ? [{ name: 'Redesign existing logo (keep brand colors)', value: 'redesign' }] : []),
            { name: 'Generate brand kit', value: 'brand-kit' },
            { name: 'Export logo to all needed sizes', value: 'auto-export' },
            { name: 'Full brand audit (consistency + accessibility)', value: 'audit' },
            { name: 'Exit', value: 'exit' },
          ],
        }]);

        if (action === 'exit') return;

        const useBrandColors = ctx.existingColors.length > 0;
        let primaryColor = ctx.existingColors[0] ?? '#2563eb';
        let useExistingColors = false;

        if (useBrandColors && ['create-ai', 'create-template', 'brand-kit'].includes(action)) {
          const { useExisting } = await inquirer.prompt([{
            type: 'confirm',
            name: 'useExisting',
            message: `Use detected brand colors (${ctx.existingColors.slice(0, 3).join(', ')})? `,
            default: true,
          }]);
          useExistingColors = useExisting;
          if (!useExisting) {
            const { color } = await inquirer.prompt([{
              type: 'input',
              name: 'color',
              message: 'Enter primary color (hex):',
              default: '#2563eb',
              validate: (v: string) => /^#[0-9a-fA-F]{6}$/.test(v) || 'Enter a valid 6-digit hex color',
            }]);
            primaryColor = color;
          }
        }

        if (action === 'create-ai' || action === 'create-template') {
          const { style } = await inquirer.prompt([{
            type: 'list',
            name: 'style',
            message: 'Design style:',
            choices: [
              { name: 'Minimal', value: 'minimal' },
              { name: 'Corporate', value: 'corporate' },
              { name: 'Creative', value: 'creative' },
              { name: 'Tech', value: 'tech' },
              { name: 'Playful', value: 'playful' },
              { name: 'Luxury', value: 'luxury' },
            ],
          }]);

          const { shape } = await inquirer.prompt([{
            type: 'list',
            name: 'shape',
            message: 'Logo shape:',
            choices: ['circle', 'rounded-square', 'hexagon', 'shield', 'diamond'],
          }]);

          const { text } = await inquirer.prompt([{
            type: 'input',
            name: 'text',
            message: 'Brand name / text for the logo:',
            default: ctx.projectName,
          }]);

          const chosenColor = useExistingColors ? ctx.existingColors[0] : primaryColor;

          const createInput = {
            type: 'logo' as const,
            text,
            shape: shape as 'circle' | 'square' | 'rounded',
            style,
            primary_color: chosenColor,
            use_ai: action === 'create-ai',
          };

          if (action === 'create-ai') {
            const { instructions } = await inquirer.prompt([{
              type: 'input',
              name: 'instructions',
              message: 'Any specific instructions for the AI? (optional):',
              default: '',
            }]);
            if (instructions) Object.assign(createInput, { mood: instructions });
          }

          console.log('\n  Generating...\n');
          const meta = await designService.create(workspace, createInput);
          formatSuccess(`Design created: ${meta.id}`);
          formatInfo(`Path: .numex/designs/${meta.id}/`);

          const { next } = await inquirer.prompt([{
            type: 'list',
            name: 'next',
            message: 'What next?',
            choices: [
              { name: 'Export to all project sizes', value: 'export' },
              { name: 'Generate variations', value: 'variations' },
              { name: 'Generate brand kit', value: 'brand-kit' },
              { name: 'Done', value: 'done' },
            ],
          }]);

          if (next === 'export') {
            console.log('\n  Exporting...\n');
            const exportResult = await autoExportDesign(workspace, meta.id, { includeSocial: true });
            formatSuccess(`Exported ${exportResult.totalFiles} files to ${exportResult.outputDir}`);
          } else if (next === 'variations') {
            console.log('\n  Generating variations...\n');
            const variations = await generateLogoVariations(workspace, {
              text,
              style,
              primary_color: chosenColor,
              count: 3,
            });
            formatSuccess(`Generated ${variations.variations.length} variation(s)`);
          } else if (next === 'brand-kit') {
            console.log('\n  Generating brand kit...\n');
            const kit = await designService.create(workspace, {
              type: 'branding',
              text,
              primary_color: chosenColor,
            });
            formatSuccess(`Brand kit created: ${kit.id}`);
          }

        } else if (action === 'redesign') {
          const logoAssets = ctx.brandAssets.filter((a) => /logo/i.test(a.relativePath));
          const { instructions } = await inquirer.prompt([{
            type: 'input',
            name: 'instructions',
            message: 'How should the logo be redesigned?',
            default: 'Modernize the logo while keeping the brand colors',
          }]);

          console.log('\n  Creating redesigned logo...\n');
          const meta = await designService.create(workspace, {
            type: 'logo',
            text: ctx.projectName,
            primary_color: logoAssets[0]?.colors[0] ?? primaryColor,
            ai: true,
            instructions,
          });
          formatSuccess(`Redesigned logo created: ${meta.id}`);

        } else if (action === 'brand-kit') {
          console.log('\n  Generating brand kit...\n');
          const kit = await designService.create(workspace, {
            type: 'branding',
            text: ctx.projectName,
            primary_color: useExistingColors ? ctx.existingColors[0] : primaryColor,
          });
          formatSuccess(`Brand kit created: ${kit.id}`);

        } else if (action === 'auto-export') {
          const designs = ctx.existingDesigns;
          if (designs.length === 0) {
            formatError('No designs found. Create a design first.');
            return;
          }
          const { designId } = await inquirer.prompt([{
            type: 'list',
            name: 'designId',
            message: 'Select design to export:',
            choices: designs,
          }]);

          const { social } = await inquirer.prompt([{
            type: 'confirm',
            name: 'social',
            message: 'Include social media sizes?',
            default: true,
          }]);

          console.log('\n  Exporting...\n');
          const result = await autoExportDesign(workspace, designId, { includeSocial: social });
          formatSuccess(`Exported ${result.totalFiles} files`);
          if (result.conflicts.length) {
            formatInfo(`Overwrote ${result.conflicts.length} existing file(s)`);
          }

        } else if (action === 'audit') {
          const designs = ctx.existingDesigns;
          if (designs.length === 0) {
            formatError('No designs found. Create a design first.');
            return;
          }
          console.log('\n  Running audit...\n');
          const consistencyReport = await checkConsistency(workspace);
          formatSection('Consistency');
          console.log(`  Score: ${consistencyReport.score}/100  |  Issues: ${consistencyReport.issues.length}`);
          if (consistencyReport.issues.length) {
            for (const issue of consistencyReport.issues) {
              console.log(`  [${issue.severity}] ${issue.designId}: ${issue.message}`);
            }
          }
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
