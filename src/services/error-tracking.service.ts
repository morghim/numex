/**
 * Error Tracking Service
 * Tracks agent errors and prevents repetition
 * خدمة تتبع الأخطاء: تتبع أخطاء الوكيل وتمنع التكرار
 */

import { knowledgeBaseService } from './knowledge-base.service.js';
import { logger } from '../utils/logger.js';
import { createProjectDatabase } from '../database/db.js';
import { KnowledgeBaseRepository } from '../database/repositories/knowledge-base.repository.js';
import { ProjectRepository } from '../database/repositories/project.repository.js';

export interface AgentError {
  id: string;
  agentId: string;
  taskId: string | null;
  errorType: string;
  errorMessage: string;
  errorContext: {
    file?: string;
    function?: string;
    code?: string;
    command?: string;
    [key: string]: any;
  };
  resolution?: string;
  occurredAt: Date;
  count: number; // How many times this error occurred
}

export interface ErrorPattern {
  pattern: string;
  errorType: string;
  commonCause: string;
  prevention: string;
  examples: string[];
}

export class ErrorTrackingService {
  /**
   * Track an error that occurred
   */
  async trackError(
    workspacePath: string,
    error: {
      agentId: string;
      taskId?: string | null;
      errorType: string;
      errorMessage: string;
      errorContext?: Record<string, any>;
      resolution?: string;
    }
  ): Promise<void> {
    try {
      // Check if similar error already exists
      const existingErrors = await this.getErrorsByAgent(
        workspacePath,
        error.agentId,
        error.errorType
      );

      // Find similar error (same type and similar message)
      const similarError = existingErrors.find((e) => {
        const messageSimilarity = this.calculateSimilarity(
          e.errorMessage.toLowerCase(),
          error.errorMessage.toLowerCase()
        );
        return messageSimilarity > 0.7; // 70% similarity threshold
      });

      if (similarError) {
        // Update count for existing error
        await this.updateErrorCount(workspacePath, similarError.id);
      } else {
        // Create new error entry
        await knowledgeBaseService.addEntry(workspacePath, {
          projectId: '', // Will be set by service
          taskId: error.taskId || null,
          agentId: error.agentId,
          contentType: 'other', // Using 'other' for errors
          content: {
            type: 'error',
            errorType: error.errorType,
            errorMessage: error.errorMessage,
            errorContext: error.errorContext || {},
            resolution: error.resolution || null,
            count: 1,
            firstOccurred: new Date().toISOString(),
            lastOccurred: new Date().toISOString(),
          },
          metadata: {
            errorType: error.errorType,
            hasResolution: !!error.resolution,
          },
        });
      }
    } catch (err: any) {
      logger.error('Failed to track error:', err.message);
      // Don't throw - error tracking shouldn't break the flow
    }
  }

  /**
   * Get errors for an agent
   */
  async getErrorsByAgent(
    workspacePath: string,
    agentId: string,
    errorType?: string
  ): Promise<AgentError[]> {
    try {
      const entries = await knowledgeBaseService.getEntriesByAgent(workspacePath, agentId);
      
      const errorEntries = entries.filter(
        (e) => e.contentType === 'other' && e.content?.type === 'error'
      );

      let errors = errorEntries.map((e) => this.mapEntryToError(e));

      if (errorType) {
        errors = errors.filter((e) => e.errorType === errorType);
      }

      // Sort by count (most frequent first) and then by date
      errors.sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return b.occurredAt.getTime() - a.occurredAt.getTime();
      });

      return errors;
    } catch (err: any) {
      logger.error('Failed to get errors:', err.message);
      return [];
    }
  }

  /**
   * Get errors for a task
   */
  async getErrorsByTask(workspacePath: string, taskId: string): Promise<AgentError[]> {
    try {
      const entries = await knowledgeBaseService.getEntriesByTask(workspacePath, taskId);
      
      const errorEntries = entries.filter(
        (e) => e.contentType === 'other' && e.content?.type === 'error'
      );

      return errorEntries.map((e) => this.mapEntryToError(e));
    } catch (err: any) {
      logger.error('Failed to get task errors:', err.message);
      return [];
    }
  }

  /**
   * Get common errors for prevention context
   */
  async getPreventionContext(
    workspacePath: string,
    agentId: string,
    taskContext?: {
      files?: string[];
      description?: string;
    }
  ): Promise<string> {
    try {
      const errors = await this.getErrorsByAgent(workspacePath, agentId);
      
      // Filter relevant errors based on task context
      let relevantErrors = errors;
      
      if (taskContext?.files) {
        // Filter errors that might be relevant to files being worked on
        relevantErrors = errors.filter((e) => {
          const errorFile = e.errorContext?.file;
          if (!errorFile) return true; // Include if no file context
          
          return taskContext.files!.some((file) => 
            file.includes(errorFile) || errorFile.includes(file)
          );
        });
      }

      // Get top 5 most frequent errors
      const topErrors = relevantErrors.slice(0, 5);

      if (topErrors.length === 0) {
        return '';
      }

      // Build prevention context
      const contextLines: string[] = [
        '## Previous Errors to Avoid:',
        '',
      ];

      for (const error of topErrors) {
        contextLines.push(`### ${error.errorType} (occurred ${error.count} time${error.count > 1 ? 's' : ''})`);
        contextLines.push(`**Error:** ${error.errorMessage}`);
        
        if (error.errorContext?.file) {
          contextLines.push(`**File:** ${error.errorContext.file}`);
        }
        
        if (error.resolution) {
          contextLines.push(`**Solution:** ${error.resolution}`);
        } else {
          contextLines.push(`**Prevention:** Avoid this pattern`);
        }
        
        contextLines.push('');
      }

      return contextLines.join('\n');
    } catch (err: any) {
      logger.error('Failed to get prevention context:', err.message);
      return '';
    }
  }

  /**
   * Get error patterns (common error types)
   */
  async getErrorPatterns(workspacePath: string, agentId: string): Promise<ErrorPattern[]> {
    try {
      const errors = await this.getErrorsByAgent(workspacePath, agentId);
      
      // Group errors by type
      const errorGroups = new Map<string, AgentError[]>();
      
      for (const error of errors) {
        if (!errorGroups.has(error.errorType)) {
          errorGroups.set(error.errorType, []);
        }
        errorGroups.get(error.errorType)!.push(error);
      }

      // Build patterns
      const patterns: ErrorPattern[] = [];
      
      for (const [errorType, typeErrors] of Array.from(errorGroups.entries())) {
        const totalCount = typeErrors.reduce((sum, e) => sum + e.count, 0);
        
        // Get common causes and prevention from error messages
        const commonCauses = this.extractCommonCauses(typeErrors);
        const prevention = this.generatePrevention(errorType, typeErrors);
        
        patterns.push({
          pattern: errorType,
          errorType,
          commonCause: commonCauses.join('; ') || 'Unknown',
          prevention,
          examples: typeErrors.slice(0, 3).map((e) => e.errorMessage),
        });
      }

      // Sort by total count
      patterns.sort((a, b) => {
        const aCount = errors.filter((e) => e.errorType === a.errorType)
          .reduce((sum, e) => sum + e.count, 0);
        const bCount = errors.filter((e) => e.errorType === b.errorType)
          .reduce((sum, e) => sum + e.count, 0);
        return bCount - aCount;
      });

      return patterns;
    } catch (err: any) {
      logger.error('Failed to get error patterns:', err.message);
      return [];
    }
  }

  /**
   * Update error count (when same error occurs again)
   */
  private async updateErrorCount(workspacePath: string, errorId: string): Promise<void> {
    try {
      const dbManager = createProjectDatabase(workspacePath);
      await dbManager.initialize();

      try {
        const kbRepo = new KnowledgeBaseRepository(dbManager);
        const entry = kbRepo.getById(errorId);

        if (entry && entry.content?.type === 'error') {
          const updatedContent = {
            ...entry.content,
            count: (entry.content.count || 1) + 1,
            lastOccurred: new Date().toISOString(),
          };

          // Update entry (we need to add update method to repository)
          // For now, we'll delete and recreate
          kbRepo.delete(errorId);
          kbRepo.create({
            id: errorId,
            projectId: entry.projectId,
            taskId: entry.taskId,
            agentId: entry.agentId,
            contentType: entry.contentType,
            content: updatedContent,
            metadata: entry.metadata,
          });
        }
      } finally {
        dbManager.close();
      }
    } catch (err: any) {
      logger.error('Failed to update error count:', err.message);
    }
  }

  /**
   * Map knowledge base entry to AgentError
   */
  private mapEntryToError(entry: any): AgentError {
    return {
      id: entry.id,
      agentId: entry.agentId,
      taskId: entry.taskId,
      errorType: entry.content?.errorType || 'unknown',
      errorMessage: entry.content?.errorMessage || '',
      errorContext: entry.content?.errorContext || {},
      resolution: entry.content?.resolution || undefined,
      occurredAt: new Date(entry.content?.firstOccurred || entry.createdAt),
      count: entry.content?.count || 1,
    };
  }

  /**
   * Calculate string similarity (simple Jaccard similarity)
   */
  private calculateSimilarity(str1: string, str2: string): number {
    const words1 = new Set(str1.split(/\s+/));
    const words2 = new Set(str2.split(/\s+/));
    
    const intersection = new Set(Array.from(words1).filter((x) => words2.has(x)));
    const union = new Set([...Array.from(words1), ...Array.from(words2)]);
    
    return union.size === 0 ? 0 : intersection.size / union.size;
  }

  /**
   * Extract common causes from error messages
   */
  private extractCommonCauses(errors: AgentError[]): string[] {
    const causes: string[] = [];
    
    // Common patterns
    const patterns = [
      { pattern: /import|require|module/i, cause: 'Import/module issues' },
      { pattern: /syntax|parse|unexpected/i, cause: 'Syntax errors' },
      { pattern: /type|TypeError|undefined|null/i, cause: 'Type errors' },
      { pattern: /permission|access|denied/i, cause: 'Permission issues' },
      { pattern: /not found|missing|does not exist/i, cause: 'File/path not found' },
      { pattern: /timeout|timed out/i, cause: 'Timeout issues' },
    ];

    for (const { pattern, cause } of patterns) {
      const matches = errors.filter((e) => pattern.test(e.errorMessage));
      if (matches.length > 0) {
        causes.push(cause);
      }
    }

    return causes;
  }

  /**
   * Generate prevention advice based on error type and examples
   */
  private generatePrevention(errorType: string, errors: AgentError[]): string {
    const preventions: string[] = [];

    // Type-specific prevention
    if (errorType.includes('import') || errorType.includes('module')) {
      preventions.push('Verify import paths and module exports');
      preventions.push('Check package.json dependencies');
    } else if (errorType.includes('syntax')) {
      preventions.push('Validate syntax before committing');
      preventions.push('Use linter to catch syntax errors');
    } else if (errorType.includes('type')) {
      preventions.push('Add proper type annotations');
      preventions.push('Check for undefined/null values');
    } else if (errorType.includes('permission')) {
      preventions.push('Check file permissions');
      preventions.push('Verify workspace access');
    } else if (errorType.includes('not found')) {
      preventions.push('Verify file paths exist');
      preventions.push('Check file names and extensions');
    }

    // General prevention
    if (preventions.length === 0) {
      preventions.push('Review error context carefully');
      preventions.push('Test changes incrementally');
    }

    return preventions.join('; ');
  }
}

export const errorTrackingService = new ErrorTrackingService();
