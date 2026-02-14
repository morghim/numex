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
import * as crypto from 'crypto';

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
  triggerDefinition?: Record<string, unknown> | null;
  preconditions?: string[] | null;
  executionSteps?: string[] | null;
  validationChecks?: string[] | null;
  metricsJson?: Record<string, unknown> | null;
  version?: number;
  rollbackToVersion?: number | null;
  scope?: 'project' | 'global';
  lastPromotedAt?: string | null;
  lastRolledBackAt?: string | null;
  roiDelta?: number;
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
  confidence?: number;
  priority?: number;
  ttlHours?: number | null;
  source?: string | null;
  lastHitAt?: string | null;
  impactDelta?: number;
  conflictDomain?: 'security' | 'correctness' | 'style';
  disabledReason?: string | null;
  status: 'draft' | 'active' | 'disabled' | 'archived' | 'expired';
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

    return Array.from(new Set(words)).sort();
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
    return [...Array.from(extensions), ...Array.from(directories)];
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
        const mergedCommands = Array.from(new Set([...existingCommands, ...(task.commands || [])]));
        const mergedFiles = Array.from(new Set([...existingFiles, ...filePatterns]));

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
        preconditions: [
          `Task title/description contains one of: ${pattern.patternKeywords.slice(0, 5).join(', ')}`,
        ],
        steps: [
          'Inspect related files and tests before editing.',
          'Apply the smallest safe patch for the detected pattern.',
          'Run focused verification for modified files.',
        ],
        validation: [
          'Relevant tests pass.',
          'No lint/type regressions in touched files.',
        ],
        metrics: {
          passRate: 0,
          cycleTimeMs: 0,
          regressionRate: 0,
        },
      };

      // Format as SKILL.md content
      const skillContent = this.formatAutoSkillMarkdown(skillDef, pattern);

      // Store in DB
      const id = `as-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      db.prepare(`
        INSERT INTO auto_skills (
          id, name, source_pattern_id, skill_content, trigger_definition,
          preconditions, execution_steps, validation_checks, metrics_json, version, scope, status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'project', 'draft')
      `).run(
        id,
        skillName,
        pattern.id,
        skillContent,
        JSON.stringify({ keywords: pattern.patternKeywords.slice(0, 5), files: pattern.patternFiles }),
        JSON.stringify(skillDef.preconditions || []),
        JSON.stringify(skillDef.steps || []),
        JSON.stringify(skillDef.validation || []),
        JSON.stringify(skillDef.metrics || {})
      );

      // Snapshot initial version for rollback support
      db.prepare(`
        INSERT INTO skill_versions (
          id, skill_id, version, skill_content, trigger_definition,
          preconditions, execution_steps, validation_checks, metrics_json,
          baseline_effectiveness, baseline_cycle_time_ms, rollout_status
        )
        VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, 0, 0, 'candidate')
      `).run(
        `sv-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        id,
        skillContent,
        JSON.stringify({ keywords: pattern.patternKeywords.slice(0, 5), files: pattern.patternFiles }),
        JSON.stringify(skillDef.preconditions || []),
        JSON.stringify(skillDef.steps || []),
        JSON.stringify(skillDef.validation || []),
        JSON.stringify(skillDef.metrics || {})
      );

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
          db.prepare(
            "UPDATE auto_skills SET status = 'active', last_promoted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
          ).run(skillId);

          // Snapshot promoted version baseline
          db.prepare(`
            INSERT INTO skill_versions (
              id, skill_id, version, skill_content, trigger_definition,
              preconditions, execution_steps, validation_checks, metrics_json,
              baseline_effectiveness, baseline_cycle_time_ms, rollout_status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
          `).run(
            `sv-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            skillId,
            Number(skill.version || 1),
            skill.skill_content,
            skill.trigger_definition,
            skill.preconditions,
            skill.execution_steps,
            skill.validation_checks,
            skill.metrics_json,
            score,
            0
          );
          logger.info(`✅ Auto-skill "${skill.name}" promoted to active (score: ${score.toFixed(2)})`);
        }

        // Auto-disable/rollback if score < 0.3 and applied 5+ times
        if (score < 0.3 && skill.times_applied >= 5 && skill.status !== 'disabled') {
          const previousVersion = db.prepare(`
            SELECT * FROM skill_versions
            WHERE skill_id = ? AND rollout_status IN ('active', 'candidate')
            ORDER BY version DESC
            LIMIT 1 OFFSET 1
          `).get(skillId) as any;

          if (previousVersion) {
            db.prepare(`
              UPDATE auto_skills
              SET skill_content = ?,
                  trigger_definition = ?,
                  preconditions = ?,
                  execution_steps = ?,
                  validation_checks = ?,
                  metrics_json = ?,
                  rollback_to_version = ?,
                  last_rolled_back_at = datetime('now'),
                  updated_at = datetime('now')
              WHERE id = ?
            `).run(
              previousVersion.skill_content,
              previousVersion.trigger_definition,
              previousVersion.preconditions,
              previousVersion.execution_steps,
              previousVersion.validation_checks,
              previousVersion.metrics_json,
              previousVersion.version,
              skillId
            );
            db.prepare("UPDATE skill_versions SET rollout_status = 'rolled_back', updated_at = datetime('now') WHERE id = ?")
              .run(previousVersion.id);
            logger.warn(`↩️ Auto-skill "${skill.name}" rolled back to version ${previousVersion.version}`);
          } else {
            db.prepare("UPDATE auto_skills SET status = 'disabled', updated_at = datetime('now') WHERE id = ?")
              .run(skillId);
            logger.warn(`⚠️ Auto-skill "${skill.name}" disabled (score: ${score.toFixed(2)})`);
          }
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
          UPDATE auto_rules SET
            occurrence_count = occurrence_count + 1,
            last_hit_at = datetime('now'),
            updated_at = datetime('now')
          WHERE id = ?
        `).run(existing.id);

        const newCount = existing.occurrence_count + 1;
        const confidence = this.deriveRuleConfidence(newCount, feedback.severity);
        const priority = this.deriveRulePriority(feedback.severity, feedback.issueType);
        const conflictDomain = this.deriveConflictDomain(feedback.issueType, feedback.severity);

        if (newCount >= threshold && existing.status === 'draft') {
          const ruleContent = this.generateRuleContent(feedback, newCount);
          db.prepare(`
            UPDATE auto_rules SET
              rule_content = ?,
              status = 'active',
              source = 'pr_review',
              confidence = ?,
              priority = ?,
              conflict_domain = ?,
              updated_at = datetime('now')
            WHERE id = ?
          `).run(ruleContent, confidence, priority, conflictDomain, existing.id);
          logger.info(`📏 Auto-rule activated: "${feedback.issueType}" (${newCount} occurrences)`);
          return { ruleGenerated: true };
        }
        return { ruleGenerated: false };
      } else {
        const id = `ar-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const fileExt = feedback.file.split('.').pop();
        const confidence = this.deriveRuleConfidence(1, feedback.severity);
        const priority = this.deriveRulePriority(feedback.severity, feedback.issueType);
        const conflictDomain = this.deriveConflictDomain(feedback.issueType, feedback.severity);
        db.prepare(`
          INSERT INTO auto_rules (id, rule_name, rule_content, source_type, source_pattern,
            project_id, file_glob, status, source, confidence, priority, conflict_domain, last_hit_at)
          VALUES (?, ?, ?, 'pr_review', ?, ?, ?, 'draft', 'pr_review', ?, ?, ?, datetime('now'))
        `).run(
          id, feedback.issueType, feedback.description,
          feedback.issueType, feedback.projectId,
          fileExt ? `**/*.${fileExt}` : null,
          confidence,
          priority,
          conflictDomain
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
              UPDATE auto_rules SET
                occurrence_count = occurrence_count + 1,
                last_hit_at = datetime('now'),
                updated_at = datetime('now')
              WHERE id = ?
            `).run(existing.id);

            const newCount = existing.occurrence_count + 1;
            if (newCount >= threshold && existing.status === 'draft') {
              const ruleContent = this.generateRuleContent(feedback, newCount);
              const confidence = this.deriveRuleConfidence(newCount, feedback.severity);
              const priority = this.deriveRulePriority(feedback.severity, feedback.issueType);
              const conflictDomain = this.deriveConflictDomain(feedback.issueType, feedback.severity);
              db.prepare(`
                UPDATE auto_rules SET
                  rule_content = ?,
                  status = 'active',
                  source = 'pr_review',
                  confidence = ?,
                  priority = ?,
                  conflict_domain = ?,
                  updated_at = datetime('now')
                WHERE id = ?
              `).run(ruleContent, confidence, priority, conflictDomain, existing.id);
              rulesGenerated++;
              logger.info(`📏 Auto-rule activated (batch): "${feedback.issueType}" (${newCount} occurrences)`);
            }
          } else {
            const id = `ar-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
            const fileExt = feedback.file.split('.').pop();
            const confidence = this.deriveRuleConfidence(1, feedback.severity);
            const priority = this.deriveRulePriority(feedback.severity, feedback.issueType);
            const conflictDomain = this.deriveConflictDomain(feedback.issueType, feedback.severity);
            db.prepare(`
              INSERT INTO auto_rules (id, rule_name, rule_content, source_type, source_pattern,
                project_id, file_glob, status, source, confidence, priority, conflict_domain, last_hit_at)
              VALUES (?, ?, ?, 'pr_review', ?, ?, ?, 'draft', 'pr_review', ?, ?, ?, datetime('now'))
            `).run(
              id, feedback.issueType, feedback.description,
              feedback.issueType, feedback.projectId,
              fileExt ? `**/*.${fileExt}` : null,
              confidence,
              priority,
              conflictDomain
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
            source = 'build_failure',
            confidence = ?,
            priority = ?,
            conflict_domain = 'correctness',
            last_hit_at = datetime('now'),
            updated_at = datetime('now')
          WHERE id = ?
        `).run(
          `Build error: ${normalizedPattern}\n\nResolution: ${resolution.slice(0, 500)}`,
          this.deriveRuleConfidence(existing.occurrence_count + 1, 'high'),
          this.deriveRulePriority('high', 'build_failure'),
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
            project_id, status, source, confidence, priority, conflict_domain, last_hit_at)
          VALUES (?, ?, ?, 'build_failure', ?, ?, 'draft', 'build_failure', ?, ?, 'correctness', datetime('now'))
        `).run(
          id,
          `build-fix-${normalizedPattern.slice(0, 30).replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
          `Build error: ${normalizedPattern}\n\nResolution: ${resolution.slice(0, 500)}`,
          normalizedPattern,
          projectId,
          this.deriveRuleConfidence(1, 'high'),
          this.deriveRulePriority('high', 'build_failure')
        );
        return { ruleGenerated: false };
      }
    } finally {
      dbManager.close();
    }
  }

  /**
   * Record a lint failure pattern and observed fix.
   */
  async recordLintFailurePattern(
    workspacePath: string,
    lintPattern: string,
    resolution: string,
    projectId: string
  ): Promise<{ ruleGenerated: boolean }> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();
    const threshold = config.learningRuleThreshold;

    try {
      const db = dbManager.getDatabase();
      const normalizedPattern = lintPattern.split('\n')[0].slice(0, 200).trim();
      if (!normalizedPattern) {
        return { ruleGenerated: false };
      }

      const existing = db.prepare(
        "SELECT * FROM auto_rules WHERE source_pattern = ? AND project_id = ? AND source_type = 'error_pattern'"
      ).get(normalizedPattern, projectId) as any;

      if (existing) {
        const newCount = Number(existing.occurrence_count || 0) + 1;
        db.prepare(`
          UPDATE auto_rules SET
            occurrence_count = ?,
            rule_content = ?,
            source = 'lint_failure',
            confidence = ?,
            priority = ?,
            conflict_domain = 'style',
            last_hit_at = datetime('now'),
            updated_at = datetime('now')
          WHERE id = ?
        `).run(
          newCount,
          `Lint error: ${normalizedPattern}\n\nResolution: ${resolution.slice(0, 500)}`,
          this.deriveRuleConfidence(newCount, 'medium'),
          this.deriveRulePriority('medium', 'lint_failure'),
          existing.id
        );

        if (newCount >= threshold && existing.status === 'draft') {
          db.prepare("UPDATE auto_rules SET status = 'active', updated_at = datetime('now') WHERE id = ?")
            .run(existing.id);
          return { ruleGenerated: true };
        }
        return { ruleGenerated: false };
      }

      const id = `ar-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      db.prepare(`
        INSERT INTO auto_rules (id, rule_name, rule_content, source_type, source_pattern,
          project_id, status, source, confidence, priority, conflict_domain, last_hit_at)
        VALUES (?, ?, ?, 'error_pattern', ?, ?, 'draft', 'lint_failure', ?, ?, 'style', datetime('now'))
      `).run(
        id,
        `lint-fix-${normalizedPattern.slice(0, 30).replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
        `Lint error: ${normalizedPattern}\n\nResolution: ${resolution.slice(0, 500)}`,
        normalizedPattern,
        projectId,
        this.deriveRuleConfidence(1, 'medium'),
        this.deriveRulePriority('medium', 'lint_failure')
      );
      return { ruleGenerated: false };
    } finally {
      dbManager.close();
    }
  }

  private deriveRuleConfidence(occurrences: number, severity: string): number {
    const severityBase: Record<string, number> = {
      critical: 0.85,
      high: 0.75,
      medium: 0.65,
      low: 0.55,
      info: 0.5,
    };
    const base = severityBase[severity?.toLowerCase()] ?? 0.55;
    const gain = Math.min(0.3, occurrences * 0.03);
    return Math.min(0.99, Number((base + gain).toFixed(3)));
  }

  private deriveRulePriority(severity: string, issueType: string): number {
    const sev = severity?.toLowerCase();
    const severityScore =
      sev === 'critical' ? 95 :
      sev === 'high' ? 85 :
      sev === 'medium' ? 70 :
      sev === 'low' ? 55 : 50;

    const type = issueType?.toLowerCase() || '';
    if (type.includes('security')) return Math.max(severityScore, 95);
    if (type.includes('build') || type.includes('correct')) return Math.max(severityScore, 80);
    if (type.includes('style') || type.includes('lint')) return Math.min(severityScore, 65);
    return severityScore;
  }

  private deriveConflictDomain(issueType: string, severity: string): 'security' | 'correctness' | 'style' {
    const type = issueType?.toLowerCase() || '';
    if (type.includes('security')) return 'security';
    if (type.includes('lint') || type.includes('style')) return 'style';
    if (severity?.toLowerCase() === 'critical' && type.includes('auth')) return 'security';
    return 'correctness';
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
        `SELECT * FROM auto_rules
         WHERE (project_id = ? OR scope = 'global')
           AND status = 'active'
           AND (
             ttl_hours IS NULL
             OR datetime(updated_at, '+' || ttl_hours || ' hours') >= datetime('now')
           )
         ORDER BY priority DESC, confidence DESC, occurrence_count DESC`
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
    status: 'draft' | 'active' | 'disabled' | 'archived' | 'expired'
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
      triggerDefinition: row.trigger_definition ? JSON.parse(row.trigger_definition) : null,
      preconditions: row.preconditions ? JSON.parse(row.preconditions) : null,
      executionSteps: row.execution_steps ? JSON.parse(row.execution_steps) : null,
      validationChecks: row.validation_checks ? JSON.parse(row.validation_checks) : null,
      metricsJson: row.metrics_json ? JSON.parse(row.metrics_json) : null,
      version: row.version ?? 1,
      rollbackToVersion: row.rollback_to_version ?? null,
      scope: row.scope ?? 'project',
      lastPromotedAt: row.last_promoted_at ?? null,
      lastRolledBackAt: row.last_rolled_back_at ?? null,
      roiDelta: row.roi_delta ?? 0,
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
      confidence: row.confidence ?? 0.5,
      priority: row.priority ?? 50,
      ttlHours: row.ttl_hours ?? null,
      source: row.source ?? null,
      lastHitAt: row.last_hit_at ?? null,
      impactDelta: row.impact_delta ?? 0,
      conflictDomain: row.conflict_domain ?? 'correctness',
      disabledReason: row.disabled_reason ?? null,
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
