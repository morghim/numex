/**
 * Unit Tests for BuildStrategy.dockerImage()
 * Verifies each strategy returns the correct Docker image for sandbox builds.
 */

import { describe, it, expect } from 'vitest';
import { nodeStrategy } from '../node.strategy.js';
import { phpComposerStrategy } from '../php-composer.strategy.js';
import { flutterStrategy } from '../flutter.strategy.js';
import { makeStrategy } from '../make.strategy.js';

describe('BuildStrategy.dockerImage()', () => {
  it('node strategy should return node:20-slim', () => {
    expect(nodeStrategy.dockerImage!()).toBe('node:20-slim');
  });

  it('php-composer strategy should return composer:2', () => {
    expect(phpComposerStrategy.dockerImage!()).toBe('composer:2');
  });

  it('flutter strategy should return a Flutter image', () => {
    const image = flutterStrategy.dockerImage!();
    expect(image).toBeTruthy();
    expect(image).toContain('flutter');
  });

  it('make strategy should return null (run on host)', () => {
    expect(makeStrategy.dockerImage!()).toBeNull();
  });

  it('all strategies should have dockerImage defined', () => {
    const strategies = [nodeStrategy, phpComposerStrategy, flutterStrategy, makeStrategy];
    for (const strategy of strategies) {
      expect(typeof strategy.dockerImage).toBe('function');
    }
  });
});
