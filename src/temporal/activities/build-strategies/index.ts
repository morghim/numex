/**
 * Build strategy registry and project detection.
 * Order: Flutter → PHP → Node → Make (more specific ecosystems first).
 */

import type { BuildStrategy, DetectedProject } from './types.js';
import { flutterStrategy } from './flutter.strategy.js';
import { phpComposerStrategy } from './php-composer.strategy.js';
import { nodeStrategy } from './node.strategy.js';
import { makeStrategy } from './make.strategy.js';

const STRATEGY_REGISTRY: BuildStrategy[] = [
  flutterStrategy,
  phpComposerStrategy,
  nodeStrategy,
  makeStrategy,
];

/**
 * Detect project type by trying each strategy in order.
 * Returns the first matching strategy and its context, or null if none match.
 */
export async function detectBuildStrategy(workspacePath: string): Promise<DetectedProject | null> {
  for (const strategy of STRATEGY_REGISTRY) {
    const matches = await strategy.detect(workspacePath);
    if (matches) {
      const context = await strategy.getContext(workspacePath);
      return { strategy, context };
    }
  }
  return null;
}

export type { BuildStrategy, DetectedProject, ProjectContext } from './types.js';
export { nodeStrategy, nodeBuildCmd } from './node.strategy.js';
export { makeStrategy } from './make.strategy.js';
export { phpComposerStrategy } from './php-composer.strategy.js';
export { flutterStrategy } from './flutter.strategy.js';
