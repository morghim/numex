/**
 * Cursur CLI Commands
 * Manage .cursur skills, rules, subagents, commands, and migration.
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import * as path from 'path';
import { cursurService } from '../../services/cursur.service.js';
import {
  fetchRemoteContent,
  parseRuleSummaryForPreview,
} from '../../services/remote-fetch.service.js';
import { showPreviewSummary, confirmApproval } from '../utils/approval.js';
import {
  formatTable,
  formatSuccess,
  formatError,
  formatInfo,
  formatSection,
  formatWarning,
} from '../utils/output.js';

function resolveWorkspace(options: { workspace?: string }): string {
  const raw = options.workspace || process.cwd();
  return path.resolve(raw);
}

export function registerCursurCommands(program: Command) {
  const cursurCmd = program
    .command('cursur')
    .description('Manage Cursur config: skills, rules, subagents, commands')
    .alias('cursor')
    .option('--workspace <path>', 'Workspace path', process.cwd())
    .option('--cursur-dir <path>', 'Cursur directory name', '.cursur');

  // List: cursur list [skills|rules|subagents|commands]
  cursurCmd
    .command('list [kind]')
    .description('List skills, rules, subagents, or commands (omit kind for all)')
    .alias('ls')
    .option('--workspace <path>', 'Workspace path')
    .option('--cursur-dir <path>', 'Cursur directory name', '.cursur')
    .option('--json', 'Output as JSON')
    .action(async (kind: string | undefined, options: { workspace?: string; cursurDir?: string; json?: boolean }) => {
      try {
        if (options.cursurDir) process.env.CURSUR_DIR = options.cursurDir;
        const workspacePath = resolveWorkspace(options);
        const kinds = kind ? [kind] : ['skills', 'rules', 'subagents', 'commands'];
        const validKinds = ['skills', 'rules', 'subagents', 'commands'];
        for (const k of kinds) {
          if (k && !validKinds.includes(k)) {
            formatError(`Invalid kind: ${k}. Use one of: ${validKinds.join(', ')}`);
            process.exit(1);
          }
        }
        const toList = kind ? [kind] : validKinds;
        const result: Record<string, unknown[]> = {};
        if (toList.includes('skills')) {
          result.skills = await cursurService.listSkills(workspacePath);
        }
        if (toList.includes('rules')) {
          result.rules = await cursurService.listRules(workspacePath);
        }
        if (toList.includes('subagents')) {
          result.subagents = await cursurService.listSubagents(workspacePath);
        }
        if (toList.includes('commands')) {
          result.commands = await cursurService.listCommands(workspacePath);
        }
        if (options.json) {
          console.log(JSON.stringify(kind ? result[kind as keyof typeof result] : result, null, 2));
          return;
        }
        if (kind) {
          const items = result[kind as keyof typeof result] as { name: string; path: string; description?: string }[];
          formatSection(kind);
          if (!items || items.length === 0) {
            formatInfo(`No ${kind} found`);
            return;
          }
          const tableData = items.map((item) => ({
            Name: item.name,
            Description: (item.description || '').substring(0, 50) + ((item.description?.length ?? 0) > 50 ? '...' : ''),
            Path: item.path,
          }));
          formatTable(tableData, ['Name', 'Description', 'Path']);
        } else {
          for (const k of validKinds) {
            const items = result[k as keyof typeof result] as { name: string; path: string; description?: string }[];
            formatSection(k);
            if (!items || items.length === 0) {
              formatInfo(`No ${k} found`);
            } else {
              const tableData = items.map((item) => ({
                Name: item.name,
                Description: (item.description || '').substring(0, 40) + ((item.description?.length ?? 0) > 40 ? '...' : ''),
              }));
              formatTable(tableData, ['Name', 'Description']);
            }
          }
        }
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        formatError(`Failed to list: ${msg}`);
        process.exit(1);
      }
    });

  // Skill create: cursur skill create <name>
  const skillCmd = cursurCmd.command('skill').description('Skill operations');
  skillCmd
    .command('create <name>')
    .description('Create a new skill in .cursur/skills/<name>/SKILL.md')
    .option('--workspace <path>', 'Workspace path')
    .option('--description <text>', 'Skill description')
    .option('--body <text>', 'Skill body (markdown)')
    .option('--tags <list>', 'Comma-separated tags (e.g. api,review)')
    .option('--when <text>', 'When to use this skill (one-liner)')
    .action(async (name: string, options: { workspace?: string; description?: string; body?: string; tags?: string; when?: string }) => {
      try {
        const workspacePath = resolveWorkspace(options);
        let description = options.description;
        if (!description) {
          const answers = await inquirer.prompt<{ description: string }>([
            { type: 'input', name: 'description', message: 'Skill description:', validate: (v: string) => (v?.trim() ? true : 'Required') },
          ]);
          description = answers.description.trim();
        }
        const created = await cursurService.createSkill(workspacePath, name, {
          description,
          body: options.body,
          tags: options.tags,
          when: options.when,
        });
        formatSuccess(`Created skill: ${created}`);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        formatError(`Failed to create skill: ${msg}`);
        process.exit(1);
      }
    });

  // Rule create: cursur rule create <name>
  const ruleCmd = cursurCmd.command('rule').description('Rule operations');

  // Rule add: cursur rule add <source> (URL or owner/repo/path/to/rule.mdc)
  ruleCmd
    .command('add <source>')
    .description('Add a rule from URL or GitHub (e.g. owner/repo/path/to/rule.mdc)')
    .option('--workspace <path>', 'Workspace path')
    .option('--cursur-dir <path>', 'Cursur directory name', '.cursur')
    .option('--yes', 'Skip confirmation and add')
    .option('--dry-run', 'Show preview only, do not write')
    .action(
      async (
        source: string,
        options: { workspace?: string; cursurDir?: string; yes?: boolean; dryRun?: boolean }
      ) => {
        try {
          if (options.cursurDir) process.env.CURSUR_DIR = options.cursurDir;
          const workspacePath = resolveWorkspace(options);
          const { content, inferredName, sourceUrl } = await fetchRemoteContent(source, {
            defaultPath: 'rule.mdc',
          });
          const summary = parseRuleSummaryForPreview(content);
          const description = summary.description?.substring(0, 120) || '(no description)';
          const preview = `Name: ${inferredName}\nSource: ${sourceUrl}\nDescription: ${description}${(summary.description?.length ?? 0) > 120 ? '...' : ''}`;
          showPreviewSummary(preview, 'Rule to add');

          const approved = await confirmApproval({
            yes: options.yes,
            dryRun: options.dryRun,
            message: 'Add this rule to the workspace?',
          });

          if (approved) {
            const rulePath = await cursurService.addRuleFromContent(
              workspacePath,
              content,
              inferredName
            );
            formatSuccess(`Added rule: ${rulePath}`);
          } else if (!options.dryRun) {
            formatInfo('Skipped.');
          }
        } catch (error: unknown) {
          const msg = error instanceof Error ? error.message : String(error);
          formatError(`Failed to add rule: ${msg}`);
          process.exit(1);
        }
      }
    );

  ruleCmd
    .command('create <name>')
    .description('Create a new rule in .cursur/rules/<name>.mdc')
    .option('--workspace <path>', 'Workspace path')
    .option('--description <text>', 'Rule description')
    .option('--globs <pattern>', 'File pattern (e.g. **/*.ts)')
    .option('--always-apply', 'Apply to every session')
    .option('--body <text>', 'Rule body (markdown)')
    .option('--priority <n>', 'Priority (higher = more important)')
    .option('--disabled', 'Create rule disabled')
    .action(
      async (
        name: string,
        options: {
          workspace?: string;
          description?: string;
          globs?: string;
          alwaysApply?: boolean;
          body?: string;
          priority?: string;
          disabled?: boolean;
        }
      ) => {
        try {
          const workspacePath = resolveWorkspace(options);
          let description = options.description;
          let globs = options.globs;
          let alwaysApply = options.alwaysApply;
          if (!description) {
            const answers = await inquirer.prompt<{ description: string; globs?: string; alwaysApply: boolean }>([
              { type: 'input', name: 'description', message: 'Rule description:', validate: (v: string) => (v?.trim() ? true : 'Required') },
              { type: 'input', name: 'globs', message: 'File pattern (optional, e.g. **/*.ts):', default: '' },
              { type: 'confirm', name: 'alwaysApply', message: 'Apply to every session?', default: false },
            ]);
            description = answers.description.trim();
            globs = answers.globs?.trim() || undefined;
            alwaysApply = answers.alwaysApply;
          }
          const priorityRaw = options.priority != null ? parseInt(options.priority, 10) : undefined;
          const priority = priorityRaw != null && !Number.isNaN(priorityRaw) ? priorityRaw : undefined;
          const created = await cursurService.createRule(workspacePath, name, {
            description,
            globs,
            alwaysApply,
            body: options.body,
            priority,
            disabled: options.disabled === true,
          });
          formatSuccess(`Created rule: ${created}`);
        } catch (error: unknown) {
          const msg = error instanceof Error ? error.message : String(error);
          formatError(`Failed to create rule: ${msg}`);
          process.exit(1);
        }
      }
    );

  // Subagent create: cursur subagent create <name>
  const subagentCmd = cursurCmd.command('subagent').description('Subagent operations');
  subagentCmd
    .command('create <name>')
    .description('Create a new subagent in .cursur/agents/<name>.md')
    .option('--workspace <path>', 'Workspace path')
    .option('--description <text>', 'Subagent description')
    .option('--body <text>', 'Subagent body (system prompt)')
    .action(async (name: string, options: { workspace?: string; description?: string; body?: string }) => {
      try {
        const workspacePath = resolveWorkspace(options);
        let description = options.description;
        if (!description) {
          const answers = await inquirer.prompt<{ description: string }>([
            { type: 'input', name: 'description', message: 'Subagent description:', validate: (v: string) => (v?.trim() ? true : 'Required') },
          ]);
          description = answers.description.trim();
        }
        const created = await cursurService.createSubagent(workspacePath, name, {
          description,
          body: options.body,
        });
        formatSuccess(`Created subagent: ${created}`);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        formatError(`Failed to create subagent: ${msg}`);
        process.exit(1);
      }
    });

  // Command create: cursur command create <name>
  const commandCmd = cursurCmd.command('command').description('Slash command operations');
  commandCmd
    .command('create <name>')
    .description('Create a new slash command in .cursur/commands/<name>.md')
    .option('--workspace <path>', 'Workspace path')
    .option('--description <text>', 'Command description')
    .option('--body <text>', 'Command body (instructions)')
    .action(async (name: string, options: { workspace?: string; description?: string; body?: string }) => {
      try {
        const workspacePath = resolveWorkspace(options);
        let description = options.description;
        if (!description) {
          const answers = await inquirer.prompt<{ description: string }>([
            { type: 'input', name: 'description', message: 'Command description:', validate: (v: string) => (v?.trim() ? true : 'Required') },
          ]);
          description = answers.description.trim();
        }
        const created = await cursurService.createCommand(workspacePath, name, {
          description,
          body: options.body,
        });
        formatSuccess(`Created command: ${created}`);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        formatError(`Failed to create command: ${msg}`);
        process.exit(1);
      }
    });

  // Migrate
  cursurCmd
    .command('migrate')
    .description('Migrate rules and commands to skills in .cursur/skills/')
    .option('--workspace <path>', 'Workspace path')
    .option('--delete-originals', 'Delete rule/command files after migration')
    .action(async (options: { workspace?: string; deleteOriginals?: boolean }) => {
      try {
        const workspacePath = resolveWorkspace(options);
        if (options.deleteOriginals) {
          formatWarning('--delete-originals will remove original rule and command files after migration.');
        }
        const result = await cursurService.migrateToSkills(workspacePath, {
          deleteOriginals: options.deleteOriginals,
        });
        if (result.migrated.length === 0) {
          formatInfo('Nothing to migrate (no applicable rules or commands found).');
          return;
        }
        formatSuccess(`Migrated ${result.migrated.length} item(s):`);
        for (const m of result.migrated) {
          console.log(`  ${m.type}: ${m.from} -> ${m.to}`);
        }
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        formatError(`Failed to migrate: ${msg}`);
        process.exit(1);
      }
    });
}
