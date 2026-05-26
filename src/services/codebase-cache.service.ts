/**
 * Codebase Analysis Caching Service
 * Implements caching for codebase analysis results to improve performance
 */

import { promises as fs } from 'fs';
import { logger } from '../utils/logger.js';
import path from 'path';
import crypto from 'crypto';
import { CodebaseAnalysis } from './codebase-analysis.service.js';

interface CacheEntry {
  analysis: CodebaseAnalysis;
  timestamp: number;
  checksum: string;
  expiresAt: number;
}

export class CodebaseCacheService {
  private cacheDir: string;
  private defaultTTL: number = 24 * 60 * 60 * 1000; // 24 hours

  constructor(cacheDir?: string) {
    this.cacheDir = cacheDir || path.join(process.cwd(), '.cache', 'codebase-analysis');
    this.ensureCacheDir();
  }

  /**
   * Ensure cache directory exists
   */
  private async ensureCacheDir(): Promise<void> {
    try {
      await fs.mkdir(this.cacheDir, { recursive: true });
    } catch (error: any) {
      if (error.code !== 'EEXIST') {
        logger.warn(`Failed to create cache directory: ${error.message}`);
      }
    }
  }

  /**
   * Calculate checksum for workspace path
   */
  private async calculateChecksum(workspacePath: string): Promise<string> {
    try {
      // Get directory stats and file list
      const stats = await fs.stat(workspacePath);
      const files = await fs.readdir(workspacePath);
      
      // Create hash from directory metadata and file list
      const hash = crypto.createHash('sha256');
      hash.update(workspacePath);
      hash.update(stats.mtime.toISOString());
      hash.update(files.sort().join(','));
      
      return hash.digest('hex');
    } catch {
      return crypto.createHash('sha256').update(workspacePath).digest('hex');
    }
  }

  /**
   * Get cache file path
   */
  private getCacheFilePath(workspacePath: string): string {
    const hash = crypto.createHash('sha256').update(workspacePath).digest('hex');
    return path.join(this.cacheDir, `${hash}.json`);
  }

  /**
   * Get cached analysis
   */
  async get(workspacePath: string): Promise<CodebaseAnalysis | null> {
    try {
      const cacheFile = this.getCacheFilePath(workspacePath);
      const content = await fs.readFile(cacheFile, 'utf-8');
      const entry: CacheEntry = JSON.parse(content);

      // Check if expired
      if (Date.now() > entry.expiresAt) {
        await fs.unlink(cacheFile).catch(() => {});
        return null;
      }

      // Verify checksum
      const currentChecksum = await this.calculateChecksum(workspacePath);
      if (currentChecksum !== entry.checksum) {
        // Workspace changed, invalidate cache
        await fs.unlink(cacheFile).catch(() => {});
        return null;
      }

      return entry.analysis;
    } catch {
      return null;
    }
  }

  /**
   * Set cached analysis
   */
  async set(workspacePath: string, analysis: CodebaseAnalysis, ttl?: number): Promise<void> {
    try {
      const checksum = await this.calculateChecksum(workspacePath);
      const entry: CacheEntry = {
        analysis,
        timestamp: Date.now(),
        checksum,
        expiresAt: Date.now() + (ttl || this.defaultTTL),
      };

      const cacheFile = this.getCacheFilePath(workspacePath);
      await fs.writeFile(cacheFile, JSON.stringify(entry, null, 2), 'utf-8');
    } catch (error: any) {
      logger.warn(`Failed to cache analysis: ${error.message}`);
    }
  }

  /**
   * Invalidate cache for workspace
   */
  async invalidate(workspacePath: string): Promise<void> {
    try {
      const cacheFile = this.getCacheFilePath(workspacePath);
      await fs.unlink(cacheFile);
    } catch {
      // File doesn't exist, that's okay
    }
  }

  /**
   * Clear all cache
   */
  async clear(): Promise<void> {
    try {
      const files = await fs.readdir(this.cacheDir);
      await Promise.all(
        files
          .filter((f) => f.endsWith('.json'))
          .map((f) => fs.unlink(path.join(this.cacheDir, f)))
      );
    } catch (error: any) {
      logger.warn(`Failed to clear cache: ${error.message}`);
    }
  }

  /**
   * Clean expired entries
   */
  async cleanExpired(): Promise<void> {
    try {
      const files = await fs.readdir(this.cacheDir);
      const now = Date.now();

      for (const file of files) {
        if (!file.endsWith('.json')) continue;

        try {
          const content = await fs.readFile(path.join(this.cacheDir, file), 'utf-8');
          const entry: CacheEntry = JSON.parse(content);

          if (now > entry.expiresAt) {
            await fs.unlink(path.join(this.cacheDir, file));
          }
        } catch {
          // Invalid file, delete it
          await fs.unlink(path.join(this.cacheDir, file)).catch(() => {});
        }
      }
    } catch (error: any) {
      logger.warn(`Failed to clean expired cache: ${error.message}`);
    }
  }
}

export const codebaseCache = new CodebaseCacheService();
