/**
 * Learning Loop Service
 * Detects repeated task patterns, auto-generates skills & rules,
 * tracks skill effectiveness, and captures knowledge automatically.
 *
 * خدمة حلقة التعلم: تكتشف الأنماط المتكررة وتولد المهارات والقواعد تلقائياً
 */

import { createProjectDatabase, databasePool } from '../database/db.js';
import { logger } from '../utils/logger.js';
import { skillService, SkillDefinition } from './skill.service.js';
import { knowledgeBaseService } from './knowledge-base.service.js';
import { config } from '../config/index.js';
import crypto from 'crypto';

// ============================================================
// Interfaces
// ============================================================

export interface TaskPattern {
  id: string;
  patternHash: string;
  patternKeywords: string[];
  patternFiles: string[];
  patternCommands: string[];
  occurrenceCount: number;
  lastTaskId: string;
  lastTaskTitle: string;
  projectId: string;
  createdAt: string;
  updatedAt: string;
}

export interface AutoSkill {
  id: string;
  name: string;
  sourcePatternId: string;
  skillContent: string;
  timesApplied: number;
  timesSucceeded: number;
  timesFailed: number;
  effectivenessScore: number;
  status: 'draft' | 'active' | 'disabled' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface AutoRule {
  id: string;
  ruleName: string;
  ruleContent: string;
  sourceType: 'pr_review' | 'build_failure' | 'error_pattern';
  sourcePattern: string;
  occurrenceCount: number;
  projectId: string;
  scope: 'project' | 'global';
  fileGlob: string | null;
  status: 'draft' | 'active';
  createdAt: string;
  updatedAt: string;
}

export interface PatternStats {
  totalPatterns: number;
  totalAutoSkills: number;
  activeAutoSkills: number;
  totalAutoRules: number;
  activeAutoRules: number;
  totalSkillApplications: number;
  averageEffectiveness: number;
}

export interface RecordTaskInput {
  id: string;
  title: string;
  description?: string;
  filesToModify?: string[];
  commands?: string[];
  projectId: string;
}

export interface ReviewFeedbackInput {
  projectId: string;
  issueType: string;
  description: string;
  file: string;
  severity: string;
}

// Stop words for keyword extraction
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
  'could', 'should', 'may', 'might', 'must', 'shall', 'can',
  'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from',
  'this', 'that', 'it', 'and', 'or', 'but', 'not', 'no', 'so',
  'if', 'then', 'than', 'when', 'where', 'how', 'what', 'which',
  'who', 'whom', 'whose', 'why', 'all', 'each', 'every', 'both',
  'few', 'more', 'most', 'other', 'some', 'such', 'only', 'own',
  'same', 'too', 'very', 'just', 'about', 'above', 'after',
  'before', 'between', 'into', 'through', 'during', 'again',
]);

export class LearningLoopService {

  private getDbManager(workspacePath: string) {
    return createProjectDatabase(workspacePath);
  }

  /**
   * Get a pooled database connection (preferred for read-heavy operations).
   */
  private async getPooledDb(workspacePath: string) {
    const manager = await databasePool.getConnection(workspacePath);
    return {
      db: manager.getDatabase(),
      release: () => databasePool.release(workspacePath),
    };
  }

  // ============================================================
  // A. Pattern Detection
  // ============================================================

  /**
   * Extract keywords from task title + description.
   * Normalizes text, removes stop words, returns sorted unique keywords.
   */
  extractKeywords(title: string, description?: string): string[] {
    const text = `${title} ${description || ''}`.toLowerCase();
    const words = text
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w));

    return [...new Set(words)].sort();
  }

  /**
   * Generate a hash for a set of keywords (for grouping similar tasks).
   */
  hashKeywords(keywords: string[]): string {
    const significant = keywords.slice(0, 10).join('|');
    return crypto.createHash('md5').update(significant).digest('hex');
  }

  /**
   * Extract file extension and directory patterns from a list of file paths.
   */
  extractFilePatterns(files: string[]): string[] {
    const extensions = new Set<string>();
    const directories = new Set<string>();
    for (const f of files) {
      const ext = f.split('.').pop();
      if (ext) extensions.add(`*.${ext}`);
      const dir = f.split('/').slice(0, -1).join('/');
      if (dir) directories.add(dir);
    }
    return [...extensions, ...directories];
  }

  /**
   * Record a completed task and check for repeating patterns.
   * When a pattern repeats >= PATTERN_THRESHOLD times, auto-generate a skill.
   */
  async recordCompletedTask(
    workspacePath: string,
    task: RecordTaskInput
  ): Promise<{ patternDetected: boolean; skillGenerated: boolean }> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const db = dbManager.getDatabase();
      const keywords = this.extractKeywords(task.title, task.description);
      if (keywords.length === 0) {
        return { patternDetected: false, skillGenerated: false };
      }

      const patternHash = this.hashKeywords(keywords);
      const filePatterns = this.extractFilePatterns(task.filesToModify || []);
      const threshold = config.learningPatternThreshold;

      // Check for existing pattern
      const existing = db.prepare(
        'SELECT * FROM task_patterns WHERE pattern_hash = ? AND project_id = ?'
      ).get(patternHash, task.projectId) as any;

      if (existing) {
        // Merge commands and file patterns
        const existingCommands: string[] = JSON.parse(existing.pattern_commands || '[]');
        const existingFiles: string[] = JSON.parse(existing.pattern_files || '[]');
        const mergedCommands = [...new Set([...existingCommands, ...(task.commands || [])])];
        const mergedFiles = [...new Set([...existingFiles, ...filePatterns])];

        db.prepare(`
          UPDATE task_patterns SET
            occurrence_count = occurrence_count + 1,
            last_task_id = ?, last_task_title = ?,
            pattern_commands = ?, pattern_files = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `).run(
          task.id, task.title,
          JSON.stringify(mergedCommands), JSON.stringify(mergedFiles),
          existing.id
        );

        const newCount = existing.occurrence_count + 1;
        logger.info(`📊 Task pattern "${patternHash.slice(0, 8)}" seen ${newCount} times`);

        // Check threshold for auto-skill generation
        if (newCount >= threshold) {
          const alreadyGenerated = db.prepare(
            'SELECT id FROM auto_skills WHERE source_pattern_id = ?'
          ).get(existing.id);

          if (!alreadyGenerated) {
            await this.generateAutoSkill(workspacePath, {
              id: existing.id,
              patternKeywords: keywords,
              patternFiles: mergedFiles,
              patternCommands: mergedCommands,
              lastTaskTitle: task.title,
              occurrenceCount: newCount,
              projectId: task.projectId,
            });
            return { patternDetected: true, skillGenerated: true };
          }
        }
        return { patternDetected: newCount >= threshold, skillGenerated: false };
      } else {
        // Insert new pattern
        const id = `tp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        db.prepare(`
          INSERT INTO task_patterns (id, pattern_hash, pattern_keywords, pattern_files,
            pattern_commands, last_task_id, last_task_title, project_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id, patternHash,
          JSON.stringify(keywords),
          JSON.stringify(filePatterns),
          JSON.stringify(task.commands || []),
          task.id, task.title, task.projectId
        );
        return { patternDetected: false, skillGenerated: false };
      }
    } finally {
      dbManager.close();
    }
  }

  // ============================================================
  // B. Auto-Skill Generation
  // ============================================================

  /**
   * Generate a skill from a detected pattern.
   */
  private async generateAutoSkill(
    workspacePath: string,
    pattern: {
      id: string;
      patternKeywords: string[];
      patternFiles: string[];
      patternCommands: string[];
      lastTaskTitle: string;
      occurrenceCount: number;
      projectId: string;
    }
  ): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const db = dbManager.getDatabase();

      // Generate skill name from top keywords
      const skillName = pattern.patternKeywords.slice(0, 3).join('-');

      // Build skill definition
      const skillDef: SkillDefinition = {
        name: skillName,
        description:
          `Auto-generated skill from ${pattern.occurrenceCount} similar tasks. ` +
          `Last task: "${pattern.lastTaskTitle}"`,
        instructions: [
          `This skill applies to tasks involving: ${pattern.patternKeywords.join(', ')}`,
          ...(pattern.patternFiles.length > 0
            ? [`Typically modifies files matching: ${pattern.patternFiles.join(', ')}`]
            : []),
        ],
        commands: pattern.patternCommands,
        triggers: pattern.patternKeywords.slice(0, 5),
      };

      // Format as SKILL.md content
      const skillContent = this.formatAutoSkillMarkdown(skillDef, pattern);

      // Store in DB
      const id = `as-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      db.prepare(`
        INSERT INTO auto_skills (id, name, source_pattern_id, skill_content, status)
        VALUES (?, ?, ?, ?, 'draft')
      `).run(id, skillName, pattern.id, skillContent);

      // Write to filesystem so SkillService.discoverSkills() picks it up
      try {
        await skillService.createSkill(workspacePath, `auto-${skillName}`, skillDef);
      } catch (fileError: any) {
        logger.warn(`⚠️ Could not write skill file: ${fileError.message}`);
      }

      // Store in knowledge base for cross-reference
      try {
        await knowledgeBaseService.addEntry(workspacePath, {
          projectId: pattern.projectId,
          agentId: 'learning-loop',
          contentType: 'decision',
          content: {
            type: 'auto-skill-generated',
            skillName,
            skillId: id,
            patternKeywords: pattern.patternKeywords,
            occurrenceCount: pattern.occurrenceCount,
          },
        });
      } catch (kbError: any) {
        logger.warn(`⚠️ Could not store auto-skill in KB: ${kbError.message}`);
      }

      logger.info(`🧠 Auto-generated skill: "${skillName}" from pattern (${pattern.occurrenceCount} occurrences)`);
    } finally {
      dbManager.close();
    }
  }

  private formatAutoSkillMarkdown(
    skill: SkillDefinition,
    pattern: { occurrenceCount: number }
  ): string {
    return [
      `# ${skill.name}`,
      '',
      '## Description',
      skill.description,
      '',
      `> Auto-generated from ${pattern.occurrenceCount} repeated task patterns.`,
      '',
      '## Instructions',
      ...skill.instructions.map((i) => `- ${i}`),
      '',
      ...(skill.commands && skill.commands.length > 0
        ? ['## Commands', ...skill.commands.map((c) => `- ${c}`), '']
        : []),
      '## Triggers',
      ...(skill.triggers || []).map((t) => `- ${t}`),
      '',
    ].join('\n');
  }

  // ============================================================
  // C. Effectiveness Tracking
  // ============================================================

  /**
   * Record that a skill was applied to a task.
   */
  async recordSkillApplication(
    workspacePath: string,
    skillId: string,
    taskId: string
  ): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const db = dbManager.getDatabase();
      const id = `sa-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      db.prepare(`
        INSERT INTO skill_applications (id, skill_id, task_id)
        VALUES (?, ?, ?)
      `).run(id, skillId, taskId);

      db.prepare(
        'UPDATE auto_skills SET times_applied = times_applied + 1, updated_at = datetime(\'now\') WHERE id = ?'
      ).run(skillId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Record the outcome of a task where a skill was applied.
   * Recalculates effectiveness and auto-promotes or disables skills.
   */
  async recordSkillOutcome(
    workspacePath: string,
    skillId: string,
    taskId: string,
    succeeded: boolean
  ): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const db = dbManager.getDatabase();

      db.prepare(`
        UPDATE skill_applications SET task_succeeded = ? WHERE skill_id = ? AND task_id = ?
      `).run(succeeded ? 1 : 0, skillId, taskId);

      if (succeeded) {
        db.prepare(
          'UPDATE auto_skills SET times_succeeded = times_succeeded + 1, updated_at = datetime(\'now\') WHERE id = ?'
        ).run(skillId);
      } else {
        db.prepare(
          'UPDATE auto_skills SET times_failed = times_failed + 1, updated_at = datetime(\'now\') WHERE id = ?'
        ).run(skillId);
      }

      // Recalculate effectiveness score
      const skill = db.prepare('SELECT * FROM auto_skills WHERE id = ?').get(skillId) as any;
      if (skill && skill.times_applied > 0) {
        const score = skill.times_succeeded / skill.times_applied;
        db.prepare(
          'UPDATE auto_skills SET effectiveness_score = ?, updated_at = datetime(\'now\') WHERE id = ?'
        ).run(score, skillId);

        // Auto-promote if score > 0.7 and applied 5+ times
        if (score > 0.7 && skill.times_applied >= 5 && skill.status === 'draft') {
          db.prepare("UPDATE auto_skills SET status = 'active', updated_at = datetime('now') WHERE id = ?").run(skillId);
          logger.info(`✅ Auto-skill "${skill.name}" promoted to active (score: ${score.toFixed(2)})`);
        }

        // Auto-disable if score < 0.3 and applied 5+ times
        if (score < 0.3 && skill.times_applied >= 5 && skill.status !== 'disabled') {
          db.prepare("UPDATE auto_skills SET status = 'disabled', updated_at = datetime('now') WHERE id = ?").run(skillId);
          logger.warn(`⚠️ Auto-skill "${skill.name}" disabled (score: ${score.toFixed(2)})`);
        }
      }
    } finally {
      dbManager.close();
    }
  }

  // ============================================================
  // D. Auto-Rule Generation
  // ============================================================

  /**
   * Record PR review feedback and detect repeated patterns.
   * When count >= RULE_THRESHOLD, auto-generate a rule.
   */
  async recordReviewFeedback(
    workspacePath: string,
    feedback: ReviewFeedbackInput
  ): Promise<{ ruleGenerated: boolean }> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    const threshold = config.learningRuleThreshold;

    try {
      const db = dbManager.getDatabase();
      const existing = db.prepare(
        "SELECT * FROM auto_rules WHERE source_pattern = ? AND project_id = ? AND source_type = 'pr_review'"
      ).get(feedback.issueType, feedback.projectId) as any;

      if (existing) {
        db.prepare(`
          UPDATE auto_rules SET occurrence_count = occurrence_count + 1, updated_at = datetime('now')
          WHERE id = ?
        `).run(existing.id);

        const newCount = existing.occurrence_count + 1;

        if (newCount >= threshold && existing.status === 'draft') {
          const ruleContent = this.generateRuleContent(feedback, newCount);
          db.prepare(`
            UPDATE auto_rules SET rule_content = ?, status = 'active', updated_at = datetime('now') WHERE id = ?
          `).run(ruleContent, existing.id);
          logger.info(`📏 Auto-rule activated: "${feedback.issueType}" (${newCount} occurrences)`);
          return { ruleGenerated: true };
        }
        return { ruleGenerated: false };
      } else {
        const id = `ar-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const fileExt = feedback.file.split('.').pop();
        db.prepare(`
          INSERT INTO auto_rules (id, rule_name, rule_content, source_type, source_pattern,
            project_id, file_glob, status)
          VALUES (?, ?, ?, 'pr_review', ?, ?, ?, 'draft')
        `).run(
          id, feedback.issueType, feedback.description,
          feedback.issueType, feedback.projectId,
          fileExt ? `**/*.${fileExt}` : null
        );
        return { ruleGenerated: false };
      }
    } finally {
      dbManager.close();
    }
  }

  /**
   * Record multiple PR review feedback items in a single transaction.
   * Much more efficient than calling recordReviewFeedback() in a loop.
   */
  async recordReviewFeedbackBatch(
    workspacePath: string,
    feedbackItems: ReviewFeedbackInput[]
  ): Promise<{ rulesGenerated: number }> {
    if (feedbackItems.length === 0) {
      return { rulesGenerated: 0 };
    }

    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    const threshold = config.learningRuleThreshold;
    let rulesGenerated = 0;

    try {
      const db = dbManager.getDatabase();

      const transaction = db.transaction(() => {
        for (const feedback of feedbackItems) {
          const existing = db.prepare(
            "SELECT * FROM auto_rules WHERE source_pattern = ? AND project_id = ? AND source_type = 'pr_review'"
          ).get(feedback.issueType, feedback.projectId) as any;

          if (existing) {
            db.prepare(`
              UPDATE auto_rules SET occurrence_count = occurrence_count + 1, updated_at = datetime('now')
              WHERE id = ?
            `).run(existing.id);

            const newCount = existing.occurrence_count + 1;
            if (newCount >= threshold && existing.status === 'draft') {
              const ruleContent = this.generateRuleContent(feedback, newCount);
              db.prepare(`
                UPDATE auto_rules SET rule_content = ?, status = 'active', updated_at = datetime('now') WHERE id = ?
              `).run(ruleContent, existing.id);
              rulesGenerated++;
              logger.info(`📏 Auto-rule activated (batch): "${feedback.issueType}" (${newCount} occurrences)`);
            }
          } else {
            const id = `ar-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
            const fileExt = feedback.file.split('.').pop();
            db.prepare(`
              INSERT INTO auto_rules (id, rule_name, rule_content, source_type, source_pattern,
                project_id, file_glob, status)
              VALUES (?, ?, ?, 'pr_review', ?, ?, ?, 'draft')
            `).run(
              id, feedback.issueType, feedback.description,
              feedback.issueType, feedback.projectId,
              fileExt ? `**/*.${fileExt}` : null
            );
          }
        }
      });

      transaction();

      logger.info(`📊 Batch recorded ${feedbackItems.length} review feedback items, ${rulesGenerated} rules generated`);
      return { rulesGenerated };
    } finally {
      dbManager.close();
    }
  }

  /**
   * Record a build failure pattern and its resolution.
   */
  async recordBuildFailurePattern(
    workspacePath: string,
    errorPattern: string,
    resolution: string,
    projectId: string
  ): Promise<{ ruleGenerated: boolean }> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    const threshold = config.learningRuleThreshold;

    try {
      const db = dbManager.getDatabase();

      // Normalize error pattern to first line / first 200 chars
      const normalizedPattern = errorPattern.split('\n')[0].slice(0, 200).trim();
      if (!normalizedPattern) {
        return { ruleGenerated: false };
      }

      const existing = db.prepare(
        "SELECT * FROM auto_rules WHERE source_pattern = ? AND project_id = ? AND source_type = 'build_failure'"
      ).get(normalizedPattern, projectId) as any;

      if (existing) {
        db.prepare(`
          UPDATE auto_rules SET
            occurrence_count = occurrence_count + 1,
            rule_content = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `).run(
          `Build error: ${normalizedPattern}\n\nResolution: ${resolution.slice(0, 500)}`,
          existing.id
        );

        const newCount = existing.occurrence_count + 1;
        if (newCount >= threshold && existing.status === 'draft') {
          db.prepare("UPDATE auto_rules SET status = 'active', updated_at = datetime('now') WHERE id = ?")
            .run(existing.id);
          logger.info(`📏 Build failure rule activated: "${normalizedPattern.slice(0, 60)}" (${newCount} occurrences)`);
          return { ruleGenerated: true };
        }
        return { ruleGenerated: false };
      } else {
        const id = `ar-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        db.prepare(`
          INSERT INTO auto_rules (id, rule_name, rule_content, source_type, source_pattern,
            project_id, status)
          VALUES (?, ?, ?, 'build_failure', ?, ?, 'draft')
        `).run(
          id,
          `build-fix-${normalizedPattern.slice(0, 30).replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
          `Build error: ${normalizedPattern}\n\nResolution: ${resolution.slice(0, 500)}`,
          normalizedPattern,
          projectId
        );
        return { ruleGenerated: false };
      }
    } finally {
      dbManager.close();
    }
  }

  private generateRuleContent(
    feedback: ReviewFeedbackInput,
    occurrenceCount: number
  ): string {
    return [
      '---',
      `description: Auto-generated rule - ${feedback.issueType}`,
      `globs: "${feedback.file.split('.').pop() ? `**/*.${feedback.file.split('.').pop()}` : '**/*'}"`,
      'alwaysApply: false',
      '---',
      `# ${feedback.issueType}`,
      '',
      `## Rule (${feedback.severity})`,
      feedback.description,
      '',
      `> This rule was auto-generated from ${occurrenceCount} PR review findings.`,
    ].join('\n');
  }

  // ============================================================
  // E. Queries
  // ============================================================

  /**
   * Get active auto-generated skills, ordered by effectiveness.
   */
  async getActiveAutoSkills(workspacePath: string): Promise<AutoSkill[]> {
    const { db, release } = await this.getPooledDb(workspacePath);
    try {
      const rows = db.prepare(
        "SELECT * FROM auto_skills WHERE status IN ('active', 'draft') ORDER BY effectiveness_score DESC"
      ).all() as any[];

      return rows.map((r) => this.mapAutoSkillRow(r));
    } finally {
      release();
    }
  }

  /**
   * Get active auto-generated rules for a project.
   */
  async getActiveAutoRules(workspacePath: string, projectId: string): Promise<AutoRule[]> {
    const { db, release } = await this.getPooledDb(workspacePath);
    try {
      const rows = db.prepare(
        "SELECT * FROM auto_rules WHERE (project_id = ? OR scope = 'global') AND status = 'active' ORDER BY occurrence_count DESC"
      ).all(projectId) as any[];

      return rows.map((r) => this.mapAutoRuleRow(r));
    } finally {
      release();
    }
  }

  /**
   * Get all task patterns for a workspace.
   */
  async getTaskPatterns(workspacePath: string): Promise<TaskPattern[]> {
    const { db, release } = await this.getPooledDb(workspacePath);
    try {
      const rows = db.prepare(
        'SELECT * FROM task_patterns ORDER BY occurrence_count DESC LIMIT 100'
      ).all() as any[];

      return rows.map((r) => this.mapPatternRow(r));
    } finally {
      release();
    }
  }

  /**
   * Get summary statistics for the learning loop.
   * Uses a single query with subqueries for efficiency.
   */
  async getPatternStats(workspacePath: string): Promise<PatternStats> {
    const { db, release } = await this.getPooledDb(workspacePath);
    try {
      const row = db.prepare(`
        SELECT
          (SELECT COUNT(*) FROM task_patterns) AS total_patterns,
          (SELECT COUNT(*) FROM auto_skills) AS total_auto_skills,
          (SELECT COUNT(*) FROM auto_skills WHERE status = 'active') AS active_auto_skills,
          (SELECT COUNT(*) FROM auto_rules) AS total_auto_rules,
          (SELECT COUNT(*) FROM auto_rules WHERE status = 'active') AS active_auto_rules,
          (SELECT COUNT(*) FROM skill_applications) AS total_skill_applications,
          (SELECT AVG(effectiveness_score) FROM auto_skills WHERE status IN ('active', 'draft') AND times_applied > 0) AS avg_effectiveness
      `).get() as any;

      return {
        totalPatterns: row.total_patterns,
        totalAutoSkills: row.total_auto_skills,
        activeAutoSkills: row.active_auto_skills,
        totalAutoRules: row.total_auto_rules,
        activeAutoRules: row.active_auto_rules,
        totalSkillApplications: row.total_skill_applications,
        averageEffectiveness: row.avg_effectiveness || 0,
      };
    } finally {
      release();
    }
  }

  /**
   * Manually update the status of an auto-skill.
   */
  async updateAutoSkillStatus(
    workspacePath: string,
    skillId: string,
    status: 'draft' | 'active' | 'disabled' | 'archived'
  ): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const db = dbManager.getDatabase();
      db.prepare("UPDATE auto_skills SET status = ?, updated_at = datetime('now') WHERE id = ?")
        .run(status, skillId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Manually update the status of an auto-rule.
   */
  async updateAutoRuleStatus(
    workspacePath: string,
    ruleId: string,
    status: 'draft' | 'active'
  ): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    try {
      const db = dbManager.getDatabase();
      db.prepare("UPDATE auto_rules SET status = ?, updated_at = datetime('now') WHERE id = ?")
        .run(status, ruleId);
    } finally {
      dbManager.close();
    }
  }

  // ============================================================
  // F. Knowledge Auto-Capture
  // ============================================================

  /**
   * Auto-capture knowledge after task completion.
   * Extracts decisions, patterns, and resolutions from agent responses.
   */
  async captureTaskKnowledge(
    workspacePath: string,
    task: { id: string; title: string; projectId: string },
    agentResponse: string,
    filesChanged: string[]
  ): Promise<void> {
    try {
      await knowledgeBaseService.addEntry(workspacePath, {
        projectId: task.projectId,
        taskId: task.id,
        agentId: 'learning-loop',
        contentType: 'decision',
        content: {
          type: 'task_resolution',
          taskTitle: task.title,
          resolution: agentResponse.slice(0, 2000),
          filesChanged,
          timestamp: new Date().toISOString(),
        },
        metadata: {
          autoCapture: true,
          keywords: this.extractKeywords(task.title, agentResponse),
        },
      });
      logger.info(`📝 Auto-captured knowledge for task "${task.title}"`);
    } catch (error: any) {
      logger.warn(`⚠️ Failed to auto-capture knowledge: ${error.message}`);
    }
  }

  // ============================================================
  // Row Mappers
  // ============================================================

  private mapAutoSkillRow(row: any): AutoSkill {
    return {
      id: row.id,
      name: row.name,
      sourcePatternId: row.source_pattern_id,
      skillContent: row.skill_content,
      timesApplied: row.times_applied,
      timesSucceeded: row.times_succeeded,
      timesFailed: row.times_failed,
      effectivenessScore: row.effectiveness_score,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapAutoRuleRow(row: any): AutoRule {
    return {
      id: row.id,
      ruleName: row.rule_name,
      ruleContent: row.rule_content,
      sourceType: row.source_type,
      sourcePattern: row.source_pattern,
      occurrenceCount: row.occurrence_count,
      projectId: row.project_id,
      scope: row.scope,
      fileGlob: row.file_glob,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapPatternRow(row: any): TaskPattern {
    return {
      id: row.id,
      patternHash: row.pattern_hash,
      patternKeywords: JSON.parse(row.pattern_keywords || '[]'),
      patternFiles: JSON.parse(row.pattern_files || '[]'),
      patternCommands: JSON.parse(row.pattern_commands || '[]'),
      occurrenceCount: row.occurrence_count,
      lastTaskId: row.last_task_id,
      lastTaskTitle: row.last_task_title,
      projectId: row.project_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}

export const learningLoopService = new LearningLoopService();
