/**
 * Learning Loop CLI Commands
 * Commands for viewing and managing auto-generated skills, rules, and patterns.
 */

import { Command } from 'commander';
import { learningLoopService } from '../../services/learning-loop.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';

export function registerLearningCommands(program: Command) {
  const learningCmd = program
    .command('learning')
    .description('Learning loop operations — auto-skills, rules, and patterns')
    .alias('learn');

  // Auto-discover skills from existing task patterns (one-shot)
  learningCmd
    .command('discover-skills')
    .description('Discover and generate skills from task patterns that meet the threshold')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const result = await learningLoopService.discoverAndGenerateSkills(workspacePath);

        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
          return;
        }

        formatSection('Auto-discover skills');
        formatSuccess(`Generated ${result.generated} skill(s), skipped ${result.skipped} (already had skills).`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // List task patterns
  learningCmd
    .command('patterns')
    .description('Show detected task patterns with occurrence counts')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const patterns = await learningLoopService.getTaskPatterns(workspacePath);

        if (options.json) {
          console.log(JSON.stringify(patterns, null, 2));
          return;
        }

        formatSection('Task Patterns');
        if (patterns.length === 0) {
          formatInfo('No patterns detected yet. Complete more tasks to see patterns emerge.');
          return;
        }

        const tableData = patterns.map((p) => ({
          ID: p.id.substring(0, 12) + '...',
          'Occurrences': p.occurrenceCount,
          'Keywords': p.patternKeywords.slice(0, 4).join(', '),
          'Last Task': (p.lastTaskTitle || '').substring(0, 40),
          'Updated': p.updatedAt?.split('T')[0] || '-',
        }));

        formatTable(tableData, ['ID', 'Occurrences', 'Keywords', 'Last Task', 'Updated']);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // List auto-skills
  learningCmd
    .command('skills')
    .description('List auto-generated skills with effectiveness scores')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const skills = await learningLoopService.getActiveAutoSkills(workspacePath);

        if (options.json) {
          console.log(JSON.stringify(skills, null, 2));
          return;
        }

        formatSection('Auto-Generated Skills');
        if (skills.length === 0) {
          formatInfo('No auto-skills generated yet. Skills are created when task patterns repeat.');
          return;
        }

        const tableData = skills.map((s) => ({
          ID: s.id.substring(0, 12) + '...',
          Name: s.name,
          Status: s.status,
          Applied: s.timesApplied,
          'Success Rate': s.timesApplied > 0
            ? `${Math.round(s.effectivenessScore * 100)}%`
            : 'N/A',
          Created: s.createdAt?.split('T')[0] || '-',
        }));

        formatTable(tableData, ['ID', 'Name', 'Status', 'Applied', 'Success Rate', 'Created']);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // List auto-rules
  learningCmd
    .command('rules')
    .description('List auto-generated rules')
    .option('--workspace <path>', 'Workspace path')
    .option('--project-id <id>', 'Project ID')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const projectId = options.projectId || workspacePath;
        const rules = await learningLoopService.getActiveAutoRules(workspacePath, projectId);

        if (options.json) {
          console.log(JSON.stringify(rules, null, 2));
          return;
        }

        formatSection('Auto-Generated Rules');
        if (rules.length === 0) {
          formatInfo('No auto-rules generated yet. Rules are created from repeated review feedback.');
          return;
        }

        const tableData = rules.map((r) => ({
          ID: r.id.substring(0, 12) + '...',
          Name: r.ruleName,
          Type: r.sourceType,
          Occurrences: r.occurrenceCount,
          Status: r.status,
          Scope: r.scope,
        }));

        formatTable(tableData, ['ID', 'Name', 'Type', 'Occurrences', 'Status', 'Scope']);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Change skill status
  learningCmd
    .command('skill-status')
    .description('Manually change skill status')
    .argument('<id>', 'Skill ID')
    .argument('<status>', 'New status (draft, active, disabled, archived)')
    .option('--workspace <path>', 'Workspace path')
    .action(async (id, status, options) => {
      try {
        if (!['draft', 'active', 'disabled', 'archived'].includes(status)) {
          formatError('Invalid status. Must be: draft, active, disabled, or archived');
          process.exit(1);
        }

        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        await learningLoopService.updateAutoSkillStatus(workspacePath, id, status);
        formatSuccess(`Skill ${id} status updated to: ${status}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Learning stats
  learningCmd
    .command('stats')
    .description('Show learning loop summary statistics')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const stats = await learningLoopService.getPatternStats(workspacePath);

        if (options.json) {
          console.log(JSON.stringify(stats, null, 2));
          return;
        }

        formatSection('Learning Loop Statistics');
        console.log(`  Task Patterns Detected:     ${stats.totalPatterns}`);
        console.log(`  Auto-Skills Generated:      ${stats.totalAutoSkills} (${stats.activeAutoSkills} active)`);
        console.log(`  Auto-Rules Generated:       ${stats.totalAutoRules} (${stats.activeAutoRules} active)`);
        console.log(`  Total Skill Applications:   ${stats.totalSkillApplications}`);
        console.log(`  Average Effectiveness:      ${stats.averageEffectiveness > 0 ? `${Math.round(stats.averageEffectiveness * 100)}%` : 'N/A'}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
