/**
 * Task Analysis Service
 * Analyzes tasks for complexity, dependencies, and priority
 */

import { Task } from '../database/repositories/task.repository.js';

export interface TaskComplexity {
  score: number;
  level: 'low' | 'medium' | 'high' | 'critical';
  factors: string[];
}

export interface TaskDependency {
  taskId: string;
  type: 'depends-on' | 'blocks' | 'related';
  reason: string;
}

export interface TaskAnalysis {
  complexity: TaskComplexity;
  dependencies: TaskDependency[];
  estimatedDuration: number; // minutes
  suggestedPriority: 'low' | 'medium' | 'high' | 'critical';
  subtasks?: string[];
  recommendations: string[];
}

export class TaskAnalysisService {
  /**
   * Decompose large task into subtasks
   */
  decomposeTask(task: Task): string[] {
    const subtasks: string[] = [];
    const description = task.description || '';

    // Check for explicit subtask markers
    const subtaskPatterns = [
      /^[-*]\s+(.+)$/gm, // Bullet points
      /^\d+\.\s+(.+)$/gm, // Numbered list
      /TODO:\s*(.+)/gi, // TODO comments
      /FIXME:\s*(.+)/gi, // FIXME comments
    ];

    for (const pattern of subtaskPatterns) {
      const matches = Array.from(description.matchAll(pattern));
      for (const match of matches) {
        if (match[1]) {
          subtasks.push(match[1].trim());
        }
      }
    }

    // If no explicit subtasks, infer from files
    if (subtasks.length === 0 && task.filesToModify && task.filesToModify.length > 3) {
      // Group files by directory
      const fileGroups = new Map<string, string[]>();
      for (const file of task.filesToModify) {
        const dir = file.split('/').slice(0, -1).join('/') || 'root';
        if (!fileGroups.has(dir)) {
          fileGroups.set(dir, []);
        }
        fileGroups.get(dir)!.push(file);
      }

      // Create subtask for each group
      for (const [dir, files] of Array.from(fileGroups.entries())) {
        subtasks.push(`Work on files in ${dir || 'root'} (${files.length} files)`);
      }
    }

    return subtasks;
  }

  /**
   * Detect task dependencies
   */
  detectDependencies(task: Task, allTasks: Task[]): TaskDependency[] {
    const dependencies: TaskDependency[] = [];

    // Check explicit dependencies
    if (task.dependencies) {
      for (const depId of task.dependencies) {
        const depTask = allTasks.find((t) => t.id === depId);
        if (depTask) {
          dependencies.push({
            taskId: depId,
            type: 'depends-on',
            reason: `Explicit dependency: ${depTask.title}`,
          });
        }
      }
    }

    // Check blockers
    if (task.blockers) {
      for (const blockerId of task.blockers) {
        const blockerTask = allTasks.find((t) => t.id === blockerId);
        if (blockerTask) {
          dependencies.push({
            taskId: blockerId,
            type: 'blocks',
            reason: `Blocked by: ${blockerTask.title}`,
          });
        }
      }
    }

    // Detect implicit dependencies from file patterns
    const taskFiles = new Set([...(task.filesToModify || []), ...(task.filesToRead || [])]);

    for (const otherTask of allTasks) {
      if (otherTask.id === task.id) continue;

      const otherFiles = new Set([
        ...(otherTask.filesToModify || []),
        ...(otherTask.filesToRead || []),
      ]);

      // Check for file overlaps
      const overlap = Array.from(taskFiles).filter((f) => otherFiles.has(f));
      if (overlap.length > 0) {
        dependencies.push({
          taskId: otherTask.id,
          type: 'related',
          reason: `Shares ${overlap.length} file(s): ${overlap.slice(0, 3).join(', ')}`,
        });
      }
    }

    return dependencies;
  }

  /**
   * Estimate task complexity
   */
  estimateComplexity(task: Task): TaskComplexity {
    let score = 0;
    const factors: string[] = [];

    // File count factor
    const fileCount = (task.filesToModify?.length || 0) + (task.filesToRead?.length || 0);
    if (fileCount > 10) {
      score += 5;
      factors.push(`Many files (${fileCount})`);
    } else if (fileCount > 5) {
      score += 3;
      factors.push(`Multiple files (${fileCount})`);
    } else if (fileCount > 1) {
      score += 1;
      factors.push(`Several files (${fileCount})`);
    }

    // Dependency factor
    const depCount = (task.dependencies?.length || 0) + (task.blockers?.length || 0);
    if (depCount > 2) {
      score += 4;
      factors.push(`Complex dependencies (${depCount})`);
    } else if (depCount > 0) {
      score += 2;
      factors.push(`Has dependencies (${depCount})`);
    }

    // Description length factor
    const descLength = task.description?.length || 0;
    if (descLength > 1000) {
      score += 3;
      factors.push('Long description');
    } else if (descLength > 500) {
      score += 1;
      factors.push('Detailed description');
    }

    // Keyword complexity
    const keywords = [
      'refactor',
      'migrate',
      'integrate',
      'implement',
      'design',
      'architecture',
    ];
    const descLower = (task.description || '').toLowerCase();
    const matchedKeywords = keywords.filter((kw) => descLower.includes(kw));
    if (matchedKeywords.length > 2) {
      score += 3;
      factors.push(`Complex keywords: ${matchedKeywords.join(', ')}`);
    } else if (matchedKeywords.length > 0) {
      score += 1;
      factors.push(`Keywords: ${matchedKeywords.join(', ')}`);
    }

    // Determine level
    let level: 'low' | 'medium' | 'high' | 'critical';
    if (score >= 10) {
      level = 'critical';
    } else if (score >= 7) {
      level = 'high';
    } else if (score >= 4) {
      level = 'medium';
    } else {
      level = 'low';
    }

    return {
      score,
      level,
      factors,
    };
  }

  /**
   * Suggest priority based on analysis
   */
  suggestPriority(task: Task, complexity: TaskComplexity): 'low' | 'medium' | 'high' | 'critical' {
    // Start with complexity-based priority
    let priority: 'low' | 'medium' | 'high' | 'critical' = complexity.level;

    // Adjust based on existing priority
    if (task.priority) {
      const existingPriority = task.priority.toLowerCase();
      if (existingPriority === 'critical' || existingPriority === 'urgent') {
        priority = 'critical';
      } else if (existingPriority === 'high') {
        priority = priority === 'critical' ? 'critical' : 'high';
      }
    }

    // Adjust based on dependencies
    if (task.blockers && task.blockers.length > 0) {
      priority = 'high'; // Blocked tasks should be high priority
    }

    // Adjust based on GitHub labels (if available)
    // This would require GitHub integration

    return priority;
  }

  /**
   * Analyze task comprehensively
   */
  analyzeTask(task: Task, allTasks: Task[] = []): TaskAnalysis {
    const complexity = this.estimateComplexity(task);
    const dependencies = this.detectDependencies(task, allTasks);
    const subtasks = this.decomposeTask(task);
    const suggestedPriority = this.suggestPriority(task, complexity);

    // Estimate duration based on complexity
    const estimatedDuration = this.estimateDuration(complexity, task);

    // Generate recommendations
    const recommendations = this.generateRecommendations(task, complexity, dependencies);

    return {
      complexity,
      dependencies,
      estimatedDuration,
      suggestedPriority,
      subtasks: subtasks.length > 0 ? subtasks : undefined,
      recommendations,
    };
  }

  /**
   * Estimate task duration in minutes
   */
  private estimateDuration(complexity: TaskComplexity, task: Task): number {
    let baseMinutes = 30; // Base 30 minutes

    // Adjust based on complexity
    switch (complexity.level) {
      case 'critical':
        baseMinutes = 240; // 4 hours
        break;
      case 'high':
        baseMinutes = 120; // 2 hours
        break;
      case 'medium':
        baseMinutes = 60; // 1 hour
        break;
      case 'low':
        baseMinutes = 30; // 30 minutes
        break;
    }

    // Adjust based on file count
    const fileCount = (task.filesToModify?.length || 0) + (task.filesToRead?.length || 0);
    baseMinutes += fileCount * 5; // 5 minutes per file

    // Adjust based on dependencies
    const depCount = (task.dependencies?.length || 0) + (task.blockers?.length || 0);
    baseMinutes += depCount * 15; // 15 minutes per dependency

    return Math.round(baseMinutes);
  }

  /**
   * Generate recommendations
   */
  private generateRecommendations(
    task: Task,
    complexity: TaskComplexity,
    dependencies: TaskDependency[]
  ): string[] {
    const recommendations: string[] = [];

    if (complexity.level === 'critical' || complexity.level === 'high') {
      recommendations.push('Consider breaking this task into smaller subtasks');
      recommendations.push('Use subagents for parallel execution');
    }

    if (dependencies.length > 0) {
      recommendations.push('Resolve dependencies before starting this task');
    }

    if (task.filesToModify && task.filesToModify.length > 5) {
      recommendations.push('Work on files in logical groups to avoid conflicts');
    }

    if (complexity.factors.some((f) => f.includes('refactor'))) {
      recommendations.push('Ensure comprehensive tests before refactoring');
    }

    if (complexity.factors.some((f) => f.includes('migrate'))) {
      recommendations.push('Create migration plan and rollback strategy');
    }

    return recommendations;
  }
}

export const taskAnalysisService = new TaskAnalysisService();
