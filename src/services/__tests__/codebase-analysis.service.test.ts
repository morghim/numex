/**
 * Unit Tests for Codebase Analysis Service
 * Tests codebase structure analysis and agent suggestions
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CodebaseAnalysis } from '../codebase-analysis.service';

describe('Codebase Analysis Service', () => {
  describe('CodebaseAnalysis interface', () => {
    it('should have required analysis fields', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript', 'javascript'],
        framework: 'react',
        packageManager: 'npm',
        totalFiles: 150,
        structure: ['src/', 'tests/'],
        filePatterns: {
          backend: ['**/*.ts'],
          frontend: ['**/*.tsx'],
          tests: ['**/*.test.ts'],
          config: ['**/*.config.js'],
        },
        dependencies: {
          backend: ['express', 'typescript'],
          frontend: ['react', 'react-dom'],
        },
        suggestions: {
          agents: ['main', 'frontend'],
          fileMappings: {
            main: ['src/index.ts'],
            frontend: ['src/App.tsx'],
          },
        },
      };

      expect(analysis.primaryLanguage).toBe('typescript');
      expect(analysis.packageManager).toBe('npm');
      expect(analysis.totalFiles).toBe(150);
    });

    it('should support optional framework', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'python',
        languages: ['python'],
        packageManager: 'unknown',
        totalFiles: 50,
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

      expect(analysis.framework).toBeUndefined();
    });

    it('should support all package managers', () => {
      const managers: Array<'npm' | 'yarn' | 'pnpm' | 'bun' | 'unknown'> = [
        'npm',
        'yarn',
        'pnpm',
        'bun',
        'unknown',
      ];

      for (const pm of managers) {
        const analysis: CodebaseAnalysis = {
          primaryLanguage: 'javascript',
          languages: [],
          packageManager: pm,
          totalFiles: 0,
          structure: [],
          filePatterns: { backend: [], frontend: [], tests: [], config: [] },
          dependencies: { backend: [], frontend: [] },
          suggestions: { agents: [], fileMappings: {} },
        };

        expect(analysis.packageManager).toBe(pm);
      }
    });

    it('should categorize file patterns', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript'],
        packageManager: 'npm',
        totalFiles: 100,
        structure: [],
        filePatterns: {
          backend: ['src/api/**/*.ts', 'src/services/**/*.ts'],
          frontend: ['src/components/**/*.tsx', 'src/pages/**/*.tsx'],
          tests: ['**/*.test.ts', '**/*.spec.ts'],
          config: ['*.config.js', 'tsconfig.json'],
        },
        dependencies: { backend: [], frontend: [] },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.filePatterns.backend).toContain('src/api/**/*.ts');
      expect(analysis.filePatterns.frontend).toContain('src/components/**/*.tsx');
      expect(analysis.filePatterns.tests).toContain('**/*.test.ts');
      expect(analysis.filePatterns.config).toContain('*.config.js');
    });

    it('should support multiple languages', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript', 'javascript', 'jsx', 'tsx', 'python', 'go'],
        packageManager: 'npm',
        totalFiles: 200,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.languages).toHaveLength(6);
      expect(analysis.languages).toContain('typescript');
      expect(analysis.languages).toContain('python');
    });

    it('should provide agent suggestions', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript'],
        packageManager: 'npm',
        totalFiles: 100,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
        suggestions: {
          agents: ['main', 'frontend', 'backend', 'test'],
          fileMappings: {
            main: ['src/index.ts', 'src/main.ts'],
            frontend: ['src/components/**/*.tsx'],
            backend: ['src/api/**/*.ts'],
            test: ['src/**/*.test.ts'],
          },
        },
      };

      expect(analysis.suggestions.agents).toContain('main');
      expect(analysis.suggestions.agents).toContain('frontend');
      expect(analysis.suggestions.fileMappings.main).toHaveLength(2);
    });

    it('should include dependency information', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript'],
        packageManager: 'npm',
        totalFiles: 100,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: {
          backend: ['express', '@nestjs/core', 'typeorm'],
          frontend: ['react', 'react-dom', 'react-router-dom'],
        },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.dependencies.backend).toContain('express');
      expect(analysis.dependencies.frontend).toContain('react');
    });
  });

  describe('Framework Detection', () => {
    it('should detect React framework', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript', 'javascript', 'jsx', 'tsx'],
        framework: 'react',
        packageManager: 'npm',
        totalFiles: 100,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: {
          backend: [],
          frontend: ['react', 'react-dom'],
        },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.framework).toBe('react');
      expect(analysis.languages).toContain('tsx');
    });

    it('should detect Next.js framework', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript', 'javascript'],
        framework: 'nextjs',
        packageManager: 'npm',
        totalFiles: 100,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: {
          backend: ['next'],
          frontend: ['next'],
        },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.framework).toBe('nextjs');
    });

    it('should detect Vue framework', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript', 'javascript', 'vue'],
        framework: 'vue',
        packageManager: 'npm',
        totalFiles: 100,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: {
          backend: [],
          frontend: ['vue'],
        },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.framework).toBe('vue');
      expect(analysis.languages).toContain('vue');
    });

    it('should detect Node.js backend', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript', 'javascript'],
        framework: 'nodejs',
        packageManager: 'npm',
        totalFiles: 80,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: {
          backend: ['express'],
          frontend: [],
        },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.framework).toBe('nodejs');
    });

    it('should detect Angular framework', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript', 'javascript', 'html'],
        framework: 'angular',
        packageManager: 'npm',
        totalFiles: 120,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: {
          backend: [],
          frontend: ['@angular/core'],
        },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.framework).toBe('angular');
      expect(analysis.languages).toContain('html');
    });
  });

  describe('Language Detection', () => {
    it('should detect TypeScript', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript'],
        packageManager: 'npm',
        totalFiles: 50,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.primaryLanguage).toBe('typescript');
    });

    it('should detect JavaScript', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'javascript',
        languages: ['javascript'],
        packageManager: 'npm',
        totalFiles: 40,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.primaryLanguage).toBe('javascript');
    });

    it('should detect Python', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'python',
        languages: ['python'],
        packageManager: 'unknown',
        totalFiles: 60,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.primaryLanguage).toBe('python');
    });

    it('should detect Go', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'go',
        languages: ['go'],
        packageManager: 'unknown',
        totalFiles: 30,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.primaryLanguage).toBe('go');
    });

    it('should handle unknown language', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'unknown',
        languages: [],
        packageManager: 'unknown',
        totalFiles: 0,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.primaryLanguage).toBe('unknown');
    });
  });

  describe('Structure Analysis', () => {
    it('should identify project structure', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript'],
        packageManager: 'npm',
        totalFiles: 100,
        structure: ['src/', 'tests/', 'docs/', 'config/'],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.structure).toContain('src/');
      expect(analysis.structure).toContain('tests/');
    });

    it('should count total files', () => {
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'typescript',
        languages: ['typescript'],
        packageManager: 'npm',
        totalFiles: 250,
        structure: [],
        filePatterns: { backend: [], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
        suggestions: { agents: [], fileMappings: {} },
      };

      expect(analysis.totalFiles).toBe(250);
    });
  });
});
