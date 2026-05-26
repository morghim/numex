/**
 * Codebase Analysis Service
 * Analyzes codebase structure to determine project type, patterns, and agent setup
 */

import { promises as fs } from 'fs';
import { logger } from '../utils/logger.js';
import * as path from 'path';
import { glob } from 'glob';

export interface CodebaseAnalysis {
  primaryLanguage: string;
  languages: string[];
  framework?: string;
  packageManager: 'npm' | 'yarn' | 'pnpm' | 'bun' | 'unknown';
  /** When backend is PHP or Flutter, set so init and agents know the primary stack. */
  backendPackageManager?: 'composer' | 'flutter';
  totalFiles: number;
  structure: string[];
  filePatterns: {
    backend: string[];
    frontend: string[];
    tests: string[];
    config: string[];
  };
  dependencies: {
    backend: string[];
    frontend: string[];
  };
  suggestions: {
    agents: string[];
    fileMappings: Record<string, string[]>;
  };
}

export async function analyzeCodebase(workspacePath: string): Promise<CodebaseAnalysis> {
  const analysis: CodebaseAnalysis = {
    primaryLanguage: 'unknown',
    languages: [],
    packageManager: 'unknown',
    totalFiles: 0,
    structure: [],
    filePatterns: {
      backend: [],
      frontend: [],
      tests: [],
      config: [],
    },
    dependencies: {
      backend: [],
      frontend: [],
    },
    suggestions: {
      agents: [],
      fileMappings: {},
    },
  };

  try {
    // ─── 1. Flutter/Dart (pubspec.yaml) ─────────────────────────────────────
    try {
      await fs.access(path.join(workspacePath, 'pubspec.yaml'));
      analysis.primaryLanguage = 'dart';
      analysis.framework = 'flutter';
      analysis.backendPackageManager = 'flutter';
      analysis.languages = ['dart'];
    } catch {
      // No pubspec.yaml
    }

    // ─── 2. PHP/Composer/Laravel (composer.json) ───────────────────────────
    if (analysis.primaryLanguage === 'unknown') {
      let composerJson: { name?: string; require?: Record<string, string> } | null = null;
      try {
        const raw = await fs.readFile(path.join(workspacePath, 'composer.json'), 'utf-8');
        composerJson = JSON.parse(raw);
      } catch {
        // No composer.json or invalid
      }
      if (composerJson?.require) {
        const req = composerJson.require as Record<string, string>;
        if (req['laravel/framework']) {
          analysis.primaryLanguage = 'php';
          analysis.framework = 'laravel';
          analysis.backendPackageManager = 'composer';
          analysis.languages = ['php'];
        } else {
          analysis.primaryLanguage = 'php';
          analysis.framework = 'php';
          analysis.backendPackageManager = 'composer';
          analysis.languages = ['php'];
        }
      }
    }

    // ─── 3. Node package manager (package.json, lockfiles) ───────────────────
    const packageManagers = [
      { file: 'package.json', type: 'npm' as const },
      { file: 'yarn.lock', type: 'yarn' as const },
      { file: 'pnpm-lock.yaml', type: 'pnpm' as const },
      { file: 'bun.lockb', type: 'bun' as const },
    ];

    for (const pm of packageManagers) {
      try {
        await fs.access(path.join(workspacePath, pm.file));
        analysis.packageManager = pm.type;
        break;
      } catch {
        // File doesn't exist, continue
      }
    }

    // Read package.json (for Node projects or frontend in mixed repos)
    let packageJson: any = {};
    try {
      const pkgContent = await fs.readFile(path.join(workspacePath, 'package.json'), 'utf-8');
      packageJson = JSON.parse(pkgContent);

      const allDeps = {
        ...(packageJson.dependencies || {}),
        ...(packageJson.devDependencies || {}),
      };
      analysis.dependencies.backend = Object.keys(allDeps);
      analysis.dependencies.frontend = Object.keys(allDeps);
    } catch (error) {
      // No package.json or invalid JSON
    }

    // ─── 4. Node framework and language (only if not already PHP/Flutter) ────
    if (analysis.primaryLanguage === 'unknown' && packageJson.dependencies) {
      if (packageJson.dependencies.react || packageJson.dependencies['react-dom']) {
        analysis.framework = 'react';
        analysis.primaryLanguage = 'typescript';
        analysis.languages.push('typescript', 'javascript', 'jsx', 'tsx');
      } else if (packageJson.dependencies.vue || packageJson.dependencies['vue-next']) {
        analysis.framework = 'vue';
        analysis.primaryLanguage = 'typescript';
        analysis.languages.push('typescript', 'javascript', 'vue');
      } else if (packageJson.dependencies.next) {
        analysis.framework = 'nextjs';
        analysis.primaryLanguage = 'typescript';
        analysis.languages.push('typescript', 'javascript', 'jsx', 'tsx');
      } else if (packageJson.dependencies.express || packageJson.dependencies['@nestjs/core']) {
        analysis.framework = 'nodejs';
        analysis.primaryLanguage = 'typescript';
        analysis.languages.push('typescript', 'javascript');
      } else if (packageJson.dependencies['@angular/core']) {
        analysis.framework = 'angular';
        analysis.primaryLanguage = 'typescript';
        analysis.languages.push('typescript', 'javascript', 'html');
      }
    }

    // If no framework detected, try to detect from files (include php, dart)
    if (analysis.primaryLanguage === 'unknown') {
      try {
        const files = await glob('**/*.{ts,js,tsx,jsx,py,java,go,rs,php,dart}', {
          cwd: workspacePath,
          ignore: ['node_modules/**', '.git/**', 'dist/**', 'build/**'],
          maxDepth: 2,
        });

        const extensions = new Set(files.map(f => path.extname(f).slice(1)));
        if (extensions.has('ts') || extensions.has('tsx')) {
          analysis.primaryLanguage = 'typescript';
          analysis.languages.push('typescript');
        } else if (extensions.has('js') || extensions.has('jsx')) {
          analysis.primaryLanguage = 'javascript';
          analysis.languages.push('javascript');
        } else if (extensions.has('php')) {
          analysis.primaryLanguage = 'php';
          analysis.languages.push('php');
        } else if (extensions.has('dart')) {
          analysis.primaryLanguage = 'dart';
          analysis.languages.push('dart');
        } else if (extensions.has('py')) {
          analysis.primaryLanguage = 'python';
          analysis.languages.push('python');
        } else if (extensions.has('java')) {
          analysis.primaryLanguage = 'java';
          analysis.languages.push('java');
        } else if (extensions.has('go')) {
          analysis.primaryLanguage = 'go';
          analysis.languages.push('go');
        } else if (extensions.has('rs')) {
          analysis.primaryLanguage = 'rust';
          analysis.languages.push('rust');
        }
      } catch (error) {
        // Ignore errors
      }
    }

    // Analyze file structure
    const files = await glob('**/*', {
      cwd: workspacePath,
      ignore: ['node_modules/**', '.git/**', 'dist/**', 'build/**', '.next/**', '.nuxt/**'],
      nodir: true,
    });

    analysis.totalFiles = files.length;

    // Categorize files
    const backendPatterns = [
      /\/api\//i,
      /\/server\//i,
      /\/backend\//i,
      /\/services\//i,
      /\/models\//i,
      /\/db\//i,
      /\/database\//i,
      /\/controllers\//i,
      /\/routes\//i,
      /\/middleware\//i,
      /\/utils\//i,
      /server\.(ts|js)$/i,
      /index\.(ts|js)$/i,
      /\.php$/i,
    ];

    const frontendPatterns = [
      /\/components\//i,
      /\/pages\//i,
      /\/views\//i,
      /\/ui\//i,
      /\/frontend\//i,
      /\/src\//i,
      /\/app\//i,
      /\.(tsx|jsx|vue)$/i,
      /\.dart$/i,
    ];

    const testPatterns = [
      /\.test\./i,
      /\.spec\./i,
      /\/tests\//i,
      /\/__tests__\//i,
      /\/test\//i,
      /\/e2e\//i,
    ];

    const configPatterns = [
      /\.config\./i,
      /\.json$/i,
      /\.yaml$/i,
      /\.yml$/i,
      /\.toml$/i,
      /\/config\//i,
      /docker-compose/i,
      /Dockerfile/i,
    ];

    for (const file of files) {
      const filePath = file.toLowerCase();
      
      if (backendPatterns.some((p) => p.test(filePath)) && 
          !frontendPatterns.some((p) => p.test(filePath))) {
        analysis.filePatterns.backend.push(file);
      }
      
      if (frontendPatterns.some((p) => p.test(filePath))) {
        analysis.filePatterns.frontend.push(file);
      }
      
      if (testPatterns.some((p) => p.test(filePath))) {
        analysis.filePatterns.tests.push(file);
      }
      
      if (configPatterns.some((p) => p.test(filePath))) {
        analysis.filePatterns.config.push(file);
      }
    }

    // Detect structure (top-level directories)
    const dirs = new Set<string>();
    for (const file of files) {
      const dir = path.dirname(file);
      if (dir !== '.' && dir !== '') {
        const topLevel = dir.split(path.sep)[0];
        if (topLevel && !topLevel.startsWith('.')) {
          dirs.add(topLevel);
        }
      }
    }
    analysis.structure = Array.from(dirs).slice(0, 15).sort();

    // Suggest agents based on file patterns
    if (analysis.filePatterns.backend.length > 0) {
      analysis.suggestions.agents.push('backend');
      // Get sample backend files (limit to 30)
      analysis.suggestions.fileMappings.backend = analysis.filePatterns.backend
        .slice(0, 30)
        .filter((f, i, arr) => arr.indexOf(f) === i); // Remove duplicates
    }

    if (analysis.filePatterns.frontend.length > 0) {
      analysis.suggestions.agents.push('frontend');
      // Get sample frontend files (limit to 30)
      analysis.suggestions.fileMappings.frontend = analysis.filePatterns.frontend
        .slice(0, 30)
        .filter((f, i, arr) => arr.indexOf(f) === i); // Remove duplicates
    }

    if (analysis.filePatterns.tests.length > 0 || analysis.filePatterns.backend.length > 0 || analysis.filePatterns.frontend.length > 0) {
      analysis.suggestions.agents.push('qa');
    }

    if (analysis.filePatterns.config.length > 0) {
      analysis.suggestions.agents.push('devops');
    }

    // Always add orchestrator first
    analysis.suggestions.agents.unshift('orchestrator');

    // Remove duplicates
    analysis.suggestions.agents = Array.from(new Set(analysis.suggestions.agents));

  } catch (error) {
    logger.error('Error analyzing codebase:', error);
    // Return minimal analysis
  }

  return analysis;
}
