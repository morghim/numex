/**
 * Design System Generator: orchestrates brand kit + component generation
 * to produce a complete, cohesive design system for a project.
 */

import { agentRuntimeRouter } from './agent-runtime-router.service.js';
import { collectWorkspaceContext } from './design-context.service.js';
import { generateUIComponent } from './ui-generator.js';
import { generateBrandKit, brandKitToCSS, brandKitToTailwindTheme } from './brand-generator.js';
import { logger } from '../utils/logger.js';
import * as fs from 'fs/promises';
import * as path from 'path';

export interface DesignSystemParams {
  industry?: string;
  tone?: string;
  audience?: string;
  components?: string[];
}

export interface DesignSystemResult {
  brandKit: any;
  components: Array<{ name: string; filename: string }>;
  outputDir: string;
  totalFiles: number;
}

export const DEFAULT_COMPONENTS = [
  'button',
  'card',
  'input',
  'modal',
  'navigation',
  'hero',
  'footer',
];

export async function generateDesignSystem(
  workspacePath: string,
  designId: string,
  params: DesignSystemParams
): Promise<DesignSystemResult> {
  const baseDir = path.join(workspacePath, '.numex', 'designs', designId, 'design-system');
  const componentsDir = path.join(baseDir, 'components');
  await fs.mkdir(componentsDir, { recursive: true });

  logger.info(`[Design System] Generating design system for design ${designId}`);

  const brandKit = await generateBrandKit(workspacePath, {
    industry: params.industry,
    tone: params.tone,
    audience: params.audience,
  });

  await fs.writeFile(path.join(baseDir, 'brand-kit.json'), JSON.stringify(brandKit, null, 2));
  await fs.writeFile(path.join(baseDir, 'design-tokens.css'), brandKitToCSS(brandKit));
  await fs.writeFile(path.join(baseDir, 'tailwind.theme.js'), brandKitToTailwindTheme(brandKit));

  let fileCount = 3;

  const brandColors = [
    brandKit.palette.primary.hex,
    brandKit.palette.secondary.hex,
    brandKit.palette.accent.hex,
  ];

  const componentList = params.components ?? DEFAULT_COMPONENTS;
  const generatedComponents: Array<{ name: string; filename: string }> = [];

  for (const componentName of componentList) {
    try {
      const result = await generateUIComponent(workspacePath, {
        componentType: componentName,
        brandColors,
      });

      await fs.writeFile(path.join(componentsDir, result.filename), result.code);
      generatedComponents.push({ name: componentName, filename: result.filename });
      fileCount++;
      logger.info(`[Design System] Generated component: ${result.filename}`);
    } catch (err) {
      logger.warn(`[Design System] Failed to generate component "${componentName}", skipping: ${err}`);
    }
  }

  const indexLines = generatedComponents.map((c) => {
    const basename = path.basename(c.filename, path.extname(c.filename));
    return `export * from './${basename}';`;
  });
  await fs.writeFile(path.join(componentsDir, 'index.ts'), indexLines.join('\n') + '\n');
  fileCount++;

  logger.info(`[Design System] Complete — ${fileCount} files generated`);

  return {
    brandKit,
    components: generatedComponents,
    outputDir: path.relative(workspacePath, baseDir),
    totalFiles: fileCount,
  };
}
