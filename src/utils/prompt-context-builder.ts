/**
 * Prompt Context Builder
 * Injects learned knowledge (auto-rules, auto-skills, KB entries)
 * into agent prompts to close the learning feedback loop.
 *
 * بنّاء سياق الأوامر: يحقن المعرفة المكتسبة في أوامر الوكلاء
 */

import { logger } from './logger.js';
import { learningLoopService, AutoSkill, AutoRule } from '../services/learning-loop.service.js';
import { knowledgeBaseService } from '../services/knowledge-base.service.js';
import { ruleEngineService } from '../services/rule-engine.service.js';

export interface PromptContextOptions {
  /** Workspace path for database lookups */
  workspacePath: string;
  /** Project ID / repo identifier for filtering rules */
  projectId: string;
  /** Task title for keyword matching */
  taskTitle?: string;
  /** Task description for richer context matching */
  taskDescription?: string;
  /** Optional task id for conflict tracking */
  taskId?: string;
  /** Optional file paths used for scoped rule matching */
  filePaths?: string[];
  /** Maximum number of KB entries to include */
  maxKBEntries?: number;
  /** Maximum total context characters to inject */
  maxContextChars?: number;
  /** Whether to include auto-rules */
  includeRules?: boolean;
  /** Whether to include auto-skills */
  includeSkills?: boolean;
  /** Whether to include KB entries */
  includeKnowledge?: boolean;
}

export interface PromptContextResult {
  /** The formatted context block to inject into prompts */
  contextBlock: string;
  /** Number of rules included */
  rulesIncluded: number;
  /** Number of skills included */
  skillsIncluded: number;
  /** Number of KB entries included */
  knowledgeIncluded: number;
}

/**
 * Build a context block from the learning loop and knowledge base.
 * Returns a formatted markdown string to prepend/append to agent prompts.
 */
export async function buildPromptContext(
  options: PromptContextOptions
): Promise<PromptContextResult> {
  const {
    workspacePath,
    projectId,
    taskTitle,
    taskDescription,
    maxKBEntries = 5,
    maxContextChars = 4000,
    includeRules = true,
    includeSkills = true,
    includeKnowledge = true,
  } = options;

  const sections: string[] = [];
  let rulesIncluded = 0;
  let skillsIncluded = 0;
  let knowledgeIncluded = 0;
  let currentChars = 0;

  // Helper to check if we can add more content
  const canAdd = (text: string): boolean => (currentChars + text.length) <= maxContextChars;
  const addSection = (text: string): boolean => {
    if (canAdd(text)) {
      sections.push(text);
      currentChars += text.length;
      return true;
    }
    return false;
  };

  // 1. Fetch and inject active auto-rules
  if (includeRules) {
    try {
      const resolved = await ruleEngineService.resolveRules(workspacePath, projectId, {
        taskId: options.taskId,
        filePaths: options.filePaths,
      });
      const rules = resolved.selected;
      if (rules.length > 0) {
        const ruleLines = formatRules(rules);
        if (addSection(ruleLines)) {
          rulesIncluded = rules.length;
        }
      }
      if (resolved.dropped.length > 0) {
        logger.info(`⚖️ Rule conflict resolution dropped ${resolved.dropped.length} conflicting rule(s)`);
      }
    } catch (error: unknown) {
      logger.warn(`⚠️ Could not fetch auto-rules for context: ${(error as Error).message}`);
    }
  }

  // 2. Fetch and inject active auto-skills matching the task
  if (includeSkills) {
    try {
      const allSkills = await learningLoopService.getActiveAutoSkills(workspacePath);
      // Filter skills by keyword overlap with task
      const relevantSkills = taskTitle
        ? filterRelevantSkills(allSkills, taskTitle, taskDescription)
        : allSkills.filter((s) => s.status === 'active').slice(0, 3);

      if (relevantSkills.length > 0) {
        const skillLines = formatSkills(relevantSkills);
        if (addSection(skillLines)) {
          skillsIncluded = relevantSkills.length;
        }
      }
    } catch (error: unknown) {
      logger.warn(`⚠️ Could not fetch auto-skills for context: ${(error as Error).message}`);
    }
  }

  // 3. Fetch and inject relevant KB entries
  if (includeKnowledge && taskTitle) {
    try {
      const kbEntries = await knowledgeBaseService.searchEntries(
        workspacePath,
        taskTitle
      );
      const topEntries = kbEntries.slice(0, maxKBEntries);
      if (topEntries.length > 0) {
        const kbLines = formatKnowledgeEntries(topEntries);
        if (addSection(kbLines)) {
          knowledgeIncluded = topEntries.length;
        }
      }
    } catch (error: unknown) {
      logger.warn(`⚠️ Could not fetch KB entries for context: ${(error as Error).message}`);
    }
  }

  // Build final context block
  const contextBlock = sections.length > 0
    ? `\n\n=== LEARNED CONTEXT (auto-generated from past work) ===\n${sections.join('\n\n')}\n=== END LEARNED CONTEXT ===\n`
    : '';

  if (sections.length > 0) {
    logger.info(
      `📚 Prompt context built: ${rulesIncluded} rules, ${skillsIncluded} skills, ${knowledgeIncluded} KB entries (${currentChars} chars)`
    );
  }

  return {
    contextBlock,
    rulesIncluded,
    skillsIncluded,
    knowledgeIncluded,
  };
}

/**
 * Enhance a prompt by injecting learned context.
 * Convenience wrapper that prepends context to the base prompt.
 */
export async function enhancePromptWithLearnedContext(
  basePrompt: string,
  options: PromptContextOptions
): Promise<string> {
  const { contextBlock } = await buildPromptContext(options);
  if (!contextBlock) {
    return basePrompt;
  }
  // Insert context before the main prompt so the model sees it first
  return `${contextBlock}\n${basePrompt}`;
}

// ============================================================
// Formatting helpers
// ============================================================

function formatRules(rules: AutoRule[]): string {
  const lines = ['### Project Rules (learned from past reviews)'];
  for (const rule of rules) {
    lines.push(`- **${rule.ruleName}** (${rule.occurrenceCount} occurrences, ${rule.sourceType})`);
    // Include a concise summary, not the full rule content
    const summary = rule.ruleContent.split('\n')
      .filter((l) => l.trim() && !l.startsWith('---') && !l.startsWith('#'))
      .slice(0, 2)
      .join(' ')
      .slice(0, 200);
    if (summary) {
      lines.push(`  ${summary}`);
    }
    if (rule.fileGlob) {
      lines.push(`  Applies to: ${rule.fileGlob}`);
    }
  }
  return lines.join('\n');
}

function formatSkills(skills: AutoSkill[]): string {
  const lines = ['### Relevant Skills (learned from past tasks)'];
  for (const skill of skills) {
    const score = (skill.effectivenessScore * 100).toFixed(0);
    lines.push(`- **${skill.name}** (effectiveness: ${score}%, applied ${skill.timesApplied}x)`);
    // Extract key instructions from skill content
    const instructions = skill.skillContent
      .split('\n')
      .filter((l) => l.startsWith('- ') && !l.includes('Auto-generated'))
      .slice(0, 3)
      .map((l) => `  ${l}`)
      .join('\n');
    if (instructions) {
      lines.push(instructions);
    }
  }
  return lines.join('\n');
}

function formatKnowledgeEntries(entries: Array<{ id: string; contentType: string; content: unknown; createdAt: Date | string }>): string {
  const lines = ['### Past Resolutions (from knowledge base)'];
  for (const entry of entries) {
    const content = typeof entry.content === 'string'
      ? entry.content
      : JSON.stringify(entry.content);
    const summary = content.slice(0, 300).replace(/\n/g, ' ');
    lines.push(`- [${entry.contentType}] ${summary}`);
  }
  return lines.join('\n');
}

function filterRelevantSkills(
  skills: AutoSkill[],
  taskTitle: string,
  taskDescription?: string
): AutoSkill[] {
  const searchText = `${taskTitle} ${taskDescription || ''}`.toLowerCase();
  const searchWords = searchText
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);

  return skills
    .map((skill) => {
      const skillText = `${skill.name} ${skill.skillContent}`.toLowerCase();
      const overlap = searchWords.filter((w) => skillText.includes(w)).length;
      return { skill, overlap };
    })
    .filter(({ overlap }) => overlap > 0)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, 3)
    .map(({ skill }) => skill);
}
