/**
 * Todo Coverage Service
 * Analyzes PR changes to determine if todos are covered
 */

import * as path from 'path';
import { logger } from '../utils/logger.js';
import { createProjectDatabase } from '../database/db.js';
import { TodoRepository, Todo } from '../database/repositories/todo.repository.js';
import { TaskRepository } from '../database/repositories/task.repository.js';

export interface CoverageAnalysis {
  todo: Todo;
  isCovered: boolean;
  reason: string;
  confidence: 'high' | 'medium' | 'low';
  suggestedFiles?: string[];
}

export interface TodoCoverageResult {
  totalTodos: number;
  coveredTodos: number;
  missingTodos: Array<{
    id: string;
    title: string;
    description: string | null;
    priority: string;
    reason: string;
    suggestedFiles?: string[];
  }>;
  coveredTodosList: Array<{
    id: string;
    title: string;
    priority: string;
  }>;
}

export class TodoCoverageService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    const resolvedPath = path.resolve(workspacePath);
    return createProjectDatabase(resolvedPath);
  }

  /**
   * Check todo coverage for a PR
   */
  async checkTodoCoverage(
    repo: string,
    prNumber: number,
    workspacePath: string
  ): Promise<TodoCoverageResult> {
    logger.info(`🔍 Checking todo coverage for PR #${prNumber}`);
    
    try {
      // Get todos associated with PR
      const todos = await this.getTodosForPR(repo, prNumber, workspacePath);
      
      if (todos.length === 0) {
        logger.info(`ℹ️  No todos found for PR #${prNumber}`);
        return {
          totalTodos: 0,
          coveredTodos: 0,
          missingTodos: [],
          coveredTodosList: [],
        };
      }

      logger.info(`📋 Found ${todos.length} todo(s) for PR #${prNumber}`);

      // Get PR details and files
      const { execCommand } = await import('../utils/shell.js');
      const prResult = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json title,body,files`);
      const prData = JSON.parse(prResult.stdout || '{}');
      
      const prFiles = (prData.files || []).map((f: any) => f.path);
      const prDescription = `${prData.title || ''} ${prData.body || ''}`.toLowerCase();
      
      // Get PR diff
      const diffResult = await execCommand(`gh api repos/${repo}/pulls/${prNumber}/files --paginate`);
      const diffFiles = JSON.parse(diffResult.stdout || '[]') as Array<{
        filename: string;
        patch?: string | null;
      }>;
      
      const prDiff = new Map<string, string>();
      for (const file of diffFiles) {
        if (file.patch) {
          prDiff.set(file.filename, file.patch);
        }
      }

      // Analyze coverage for each todo
      const coverageResults: CoverageAnalysis[] = [];
      for (const todo of todos) {
        const analysis = await this.analyzeCodeCoverage(
          todo,
          prFiles,
          prDiff,
          prDescription
        );
        coverageResults.push(analysis);
      }

      // Generate coverage report
      return this.generateCoverageReport(todos, coverageResults);
    } catch (error: any) {
      logger.error(`❌ Error checking todo coverage:`, error);
      // Return empty result on error
      return {
        totalTodos: 0,
        coveredTodos: 0,
        missingTodos: [],
        coveredTodosList: [],
      };
    }
  }

  /**
   * Get todos associated with PR
   */
  private async getTodosForPR(
    repo: string,
    prNumber: number,
    workspacePath: string
  ): Promise<Todo[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const { ProjectRepository } = await import('../database/repositories/project.repository.js');
      const projectRepo = new ProjectRepository(dbManager);
      const taskRepo = new TaskRepository(dbManager);
      const todoRepo = new TodoRepository(dbManager);

      // Get project by workspace path
      const resolvedWorkspacePath = path.resolve(workspacePath);
      const projects = projectRepo.getAll();
      const project = projects.find((p) => {
        const storedPath = path.resolve(p.workspacePath);
        return storedPath === resolvedWorkspacePath;
      });

      if (!project) {
        logger.info(`ℹ️  No project found for workspace: ${workspacePath}`);
        return [];
      }

      // Find task by GitHub issue/PR number
      const tasks = taskRepo.getByProject(project.id);
      const task = tasks.find((t) => t.githubIssueNumber === prNumber);

      if (!task) {
        logger.info(`ℹ️  No task found for PR #${prNumber}`);
        return [];
      }

      // Get todos for that task
      const todos = todoRepo.getByTaskId(task.id);
      return todos;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Analyze if a todo is covered by PR changes
   */
  private async analyzeCodeCoverage(
    todo: Todo,
    prFiles: string[],
    prDiff: Map<string, string>,
    prDescription: string
  ): Promise<CoverageAnalysis> {
    const todoTitle = todo.title.toLowerCase();
    const todoDescription = (todo.description || '').toLowerCase();
    const todoText = `${todoTitle} ${todoDescription}`;

    // Strategy 1: Text matching in PR description
    const descriptionMatch = this.checkTextMatch(todoText, prDescription);
    if (descriptionMatch) {
      return {
        todo,
        isCovered: true,
        reason: 'Todo mentioned or referenced in PR description',
        confidence: 'medium',
      };
    }

    // Strategy 2: Text matching in file names
    const fileMatch = this.checkFileMatch(todoText, prFiles);
    if (fileMatch.matched) {
      return {
        todo,
        isCovered: true,
        reason: `Todo keywords found in modified files: ${fileMatch.files.join(', ')}`,
        confidence: 'medium',
        suggestedFiles: fileMatch.files,
      };
    }

    // Strategy 3: Text matching in code changes
    const codeMatch = this.checkCodeMatch(todoText, prDiff);
    if (codeMatch.matched) {
      return {
        todo,
        isCovered: true,
        reason: `Todo keywords found in code changes: ${codeMatch.files.join(', ')}`,
        confidence: 'high',
        suggestedFiles: codeMatch.files,
      };
    }

    // Strategy 4: Semantic analysis (basic keyword matching)
    const semanticMatch = this.checkSemanticMatch(todo, prFiles, prDiff);
    if (semanticMatch.matched) {
      return {
        todo,
        isCovered: true,
        reason: semanticMatch.reason,
        confidence: semanticMatch.confidence,
        suggestedFiles: semanticMatch.files,
      };
    }

    // Not covered
    const suggestedFiles = this.suggestRelevantFiles(todo, prFiles);
    return {
      todo,
      isCovered: false,
      reason: 'No evidence of todo implementation found in PR changes',
      confidence: 'medium',
      suggestedFiles,
    };
  }

  /**
   * Check if todo text matches PR description
   */
  private checkTextMatch(todoText: string, prDescription: string): boolean {
    // Extract keywords from todo (remove common words)
    const keywords = this.extractKeywords(todoText);
    if (keywords.length === 0) return false;

    // Check if significant keywords appear in PR description
    const matchedKeywords = keywords.filter(keyword => 
      prDescription.includes(keyword) && keyword.length > 3
    );

    // Require at least 2 keywords or 1 important keyword
    return matchedKeywords.length >= 2 || 
           keywords.some(k => k.length > 6 && prDescription.includes(k));
  }

  /**
   * Check if todo keywords match file names
   */
  private checkFileMatch(todoText: string, prFiles: string[]): {
    matched: boolean;
    files: string[];
  } {
    const keywords = this.extractKeywords(todoText);
    const matchedFiles: string[] = [];

    for (const file of prFiles) {
      const fileName = file.toLowerCase();
      const matched = keywords.some(keyword => 
        fileName.includes(keyword) && keyword.length > 3
      );
      if (matched) {
        matchedFiles.push(file);
      }
    }

    return {
      matched: matchedFiles.length > 0,
      files: matchedFiles,
    };
  }

  /**
   * Check if todo keywords match code changes
   */
  private checkCodeMatch(todoText: string, prDiff: Map<string, string>): {
    matched: boolean;
    files: string[];
  } {
    const keywords = this.extractKeywords(todoText);
    const matchedFiles: string[] = [];

    for (const [file, patch] of Array.from(prDiff.entries())) {
      const patchLower = patch.toLowerCase();
      const matched = keywords.some(keyword => 
        patchLower.includes(keyword) && keyword.length > 4
      );
      if (matched) {
        matchedFiles.push(file);
      }
    }

    return {
      matched: matchedFiles.length > 0,
      files: matchedFiles,
    };
  }

  /**
   * Basic semantic analysis
   */
  private checkSemanticMatch(
    todo: Todo,
    prFiles: string[],
    prDiff: Map<string, string>
  ): {
    matched: boolean;
    reason: string;
    confidence: 'high' | 'medium' | 'low';
    files?: string[];
  } {
    const todoTitle = todo.title.toLowerCase();
    const todoDesc = (todo.description || '').toLowerCase();

    // Check for common implementation patterns
    const patterns = [
      { keywords: ['test', 'spec', 'unit'], files: prFiles.filter(f => f.includes('test') || f.includes('spec')) },
      { keywords: ['auth', 'login', 'password'], files: prFiles.filter(f => f.includes('auth') || f.includes('login')) },
      { keywords: ['api', 'endpoint', 'route'], files: prFiles.filter(f => f.includes('api') || f.includes('route')) },
      { keywords: ['ui', 'component', 'page'], files: prFiles.filter(f => f.includes('component') || f.includes('page')) },
      { keywords: ['db', 'database', 'model'], files: prFiles.filter(f => f.includes('model') || f.includes('db')) },
    ];

    for (const pattern of patterns) {
      const hasKeywords = pattern.keywords.some(k => 
        todoTitle.includes(k) || todoDesc.includes(k)
      );
      if (hasKeywords && pattern.files.length > 0) {
        return {
          matched: true,
          reason: `Implementation pattern detected: ${pattern.keywords[0]} related files modified`,
          confidence: 'medium',
          files: pattern.files,
        };
      }
    }

    return {
      matched: false,
      reason: '',
      confidence: 'low',
    };
  }

  /**
   * Suggest relevant files that should be checked
   */
  private suggestRelevantFiles(todo: Todo, prFiles: string[]): string[] {
    const todoText = `${todo.title} ${todo.description || ''}`.toLowerCase();
    const keywords = this.extractKeywords(todoText);

    // Suggest files that might be relevant based on keywords
    const suggested: string[] = [];
    for (const file of prFiles) {
      const fileName = file.toLowerCase();
      if (keywords.some(k => fileName.includes(k) && k.length > 3)) {
        suggested.push(file);
      }
    }

    return suggested.slice(0, 5); // Limit to 5 files
  }

  /**
   * Extract keywords from text (remove common words)
   */
  private extractKeywords(text: string): string[] {
    const commonWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
      'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should',
      'could', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those',
      'add', 'update', 'fix', 'implement', 'create', 'make', 'change', 'modify',
    ]);

    return text
      .toLowerCase()
      .split(/\s+/)
      .filter(word => word.length > 2 && !commonWords.has(word))
      .map(word => word.replace(/[^\w]/g, ''))
      .filter(word => word.length > 0);
  }

  /**
   * Generate coverage report
   */
  private generateCoverageReport(
    todos: Todo[],
    coverageResults: CoverageAnalysis[]
  ): TodoCoverageResult {
    const covered = coverageResults.filter(r => r.isCovered);
    const missing = coverageResults.filter(r => !r.isCovered);

    return {
      totalTodos: todos.length,
      coveredTodos: covered.length,
      missingTodos: missing.map(r => ({
        id: r.todo.id,
        title: r.todo.title,
        description: r.todo.description,
        priority: r.todo.priority,
        reason: r.reason,
        suggestedFiles: r.suggestedFiles,
      })),
      coveredTodosList: covered.map(r => ({
        id: r.todo.id,
        title: r.todo.title,
        priority: r.todo.priority,
      })),
    };
  }
}

export const todoCoverageService = new TodoCoverageService();
