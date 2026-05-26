/**
 * Skill CLI Commands
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import { skillService } from '../../services/skill.service.js';
import { fetchRemoteContent } from '../../services/remote-fetch.service.js';
import {
  formatTable,
  formatSuccess,
  formatError,
  formatInfo,
  formatSection,
  formatWarning,
  toErrorMessage,
} from '../utils/output.js';
import { showPreviewSummary, confirmApproval, buildAddPreview, confirmMultiSelect } from '../utils/approval.js';
import { discoverSkillsFromRepo } from '../../services/repo-skills.service.js';
import { runDiscoverPhases, addApprovedCandidates } from '../../services/skill-discover-orchestrator.service.js';
import { checkCursorCompatibility } from '../../services/skill-cursor-compat.service.js';
import { resolveWorkspace } from '../utils/workspace.js';
import { promises as fs } from 'fs';
import * as path from 'path';

export function registerSkillCommands(program: Command) {
  const skillCmd = program
    .command('skill')
    .description('Manage skills')
    .alias('sk');

  // List skills
  skillCmd
    .command('list')
    .description('List available skills')
    .alias('ls')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = resolveWorkspace(options);
        const skills = await skillService.discoverSkills(workspacePath);

        if (options.json) {
          console.log(JSON.stringify(skills, null, 2));
          return;
        }

        formatSection('Skills');
        if (skills.length === 0) {
          formatInfo('No skills found');
          return;
        }

        const tableData = skills.map((skill) => ({
          Name: skill.name,
          Description: skill.description.substring(0, 50) + (skill.description.length > 50 ? '...' : ''),
          Instructions: skill.instructions?.length || 0,
          Commands: skill.commands?.length || 0,
        }));

        formatTable(tableData, ['Name', 'Description', 'Instructions', 'Commands']);
      } catch (error: unknown) {
        formatError(`Failed to list skills: ${toErrorMessage(error)}`);
        process.exit(1);
      }
    });

  // Show skill details
  skillCmd
    .command('show <name>')
    .description('Show skill details')
    .option('--workspace <path>', 'Workspace path')
    .action(async (name, options) => {
      try {
        const workspacePath = resolveWorkspace(options);
        const skills = await skillService.discoverSkills(workspacePath);
        const skill = skills.find((s) => s.name.toLowerCase() === name.toLowerCase());

        if (!skill) {
          formatError(`Skill "${name}" not found`);
          process.exit(1);
        }

        formatSection(`Skill: ${skill.name}`);
        console.log(`\nDescription: ${skill.description}\n`);

        if (skill.instructions && skill.instructions.length > 0) {
          console.log('Instructions:');
          skill.instructions.forEach((instruction) => {
            console.log(`  - ${instruction}`);
          });
          console.log('');
        }

        if (skill.commands && skill.commands.length > 0) {
          console.log('Commands:');
          skill.commands.forEach((command) => {
            console.log(`  - ${command}`);
          });
          console.log('');
        }

        if (skill.scripts && skill.scripts.length > 0) {
          console.log('Scripts:');
          skill.scripts.forEach((script) => {
            console.log(`  - ${script}`);
          });
          console.log('');
        }

        if (skill.triggers && skill.triggers.length > 0) {
          console.log('Triggers:');
          skill.triggers.forEach((trigger) => {
            console.log(`  - ${trigger}`);
          });
          console.log('');
        }
      } catch (error: unknown) {
        formatError(`Failed to show skill: ${toErrorMessage(error)}`);
        process.exit(1);
      }
    });

  // Create new skill
  skillCmd
    .command('create <name>')
    .description('Create a new skill')
    .option('--workspace <path>', 'Workspace path')
    .option('--template', 'Use template file')
    .action(async (name, options) => {
      try {
        const workspacePath = resolveWorkspace(options);

        if (options.template) {
          // Copy template
          const templatePath = path.join(__dirname, '../../../templates/SKILL.md');
          const skillDir = path.join(workspacePath, '.opencode/skills');
          await fs.mkdir(skillDir, { recursive: true });
          const skillFile = path.join(skillDir, `${name}.md`);

          try {
            const templateContent = await fs.readFile(templatePath, 'utf-8');
            const skillContent = templateContent.replace(/# Skill Name/, `# ${name}`);
            await fs.writeFile(skillFile, skillContent, 'utf-8');
            formatSuccess(`Created skill file: ${skillFile}`);
          } catch (templateError: unknown) {
            formatError(`Failed to use template: ${toErrorMessage(templateError)}`);
            process.exit(1);
          }
        } else {
          // Interactive creation
          const answers = await inquirer.prompt([
            {
              type: 'input',
              name: 'description',
              message: 'Skill description:',
              validate: (input: string) => input.length > 0 || 'Description is required',
            },
            {
              type: 'editor',
              name: 'instructions',
              message: 'Enter instructions (one per line):',
            },
            {
              type: 'input',
              name: 'commands',
              message: 'Commands (comma-separated):',
            },
            {
              type: 'input',
              name: 'triggers',
              message: 'Triggers (comma-separated):',
            },
          ]);

          const skillDefinition = {
            name,
            description: answers.description,
            instructions: answers.instructions
              .split('\n')
              .map((line: string) => line.trim())
              .filter((line: string) => line.length > 0),
            commands: answers.commands
              ? answers.commands.split(',').map((cmd: string) => cmd.trim())
              : [],
            triggers: answers.triggers
              ? answers.triggers.split(',').map((trigger: string) => trigger.trim())
              : [],
          };

          const skillFile = await skillService.createSkill(workspacePath, name, skillDefinition);
          formatSuccess(`Created skill: ${skillFile}`);
        }
      } catch (error: unknown) {
        formatError(`Failed to create skill: ${toErrorMessage(error)}`);
        process.exit(1);
      }
    });

  // Add skill from URL or GitHub (owner/repo or owner/repo/path)
  skillCmd
    .command('add <source>')
    .description('Add a skill from URL or GitHub (e.g. owner/repo or owner/repo/path/to/SKILL.md)')
    .option('--workspace <path>', 'Workspace path')
    .option('--yes', 'Skip confirmation and add')
    .option('--dry-run', 'Show preview only, do not write')
    .action(async (source: string, options: { workspace?: string; yes?: boolean; dryRun?: boolean }) => {
      try {
        const workspacePath = resolveWorkspace(options);
        const { content, inferredName, sourceUrl } = await fetchRemoteContent(source);

        const parsed = skillService.parseSkillContent(content);
        const name = parsed?.name || inferredName;
        const description = parsed?.description ?? '(no description)';

        const validation = skillService.validateSkillDefinition(parsed);
        if (!validation.valid) {
          formatInfo('Validation: ' + validation.errors.join(' '));
        }

        showPreviewSummary(buildAddPreview(name, sourceUrl, description), 'Skill to add');

        const approved = await confirmApproval({
          yes: options.yes,
          dryRun: options.dryRun,
          message: 'Add this skill to the workspace?',
        });

        if (approved) {
          if (!validation.valid) {
            formatInfo('Adding anyway (validation warnings above).');
          }
          const skillFile = await skillService.addSkillFromContent(workspacePath, content, name);
          formatSuccess(`Added skill: ${skillFile}`);
        } else if (!options.dryRun) {
          formatInfo('Skipped.');
        }
      } catch (error: unknown) {
        formatError(`Failed to add skill: ${toErrorMessage(error)}`);
        process.exit(1);
      }
    });

  // Discover skills: analyze workspace → detect needs → search → security → approve → add to .cursur/skills
  skillCmd
    .command('discover')
    .description('Analyze workspace, detect needed skills, search candidates, show security summary, approve and add to .cursur/skills')
    .option('--workspace <path>', 'Workspace path')
    .option('--yes', 'Add all recommended skills without prompting')
    .option('--dry-run', 'Show analysis and candidates only, do not add')
    .option('--no-gap-analysis', 'Recommend skills for all required topics (do not filter by existing coverage)')
    .option('--allow-incompatible', 'Add skills even if Cursor compatibility check fails')
    .action(
      async (
        options: { workspace?: string; yes?: boolean; dryRun?: boolean; gapAnalysis?: boolean; allowIncompatible?: boolean }
      ) => {
        try {
          const workspacePath = resolveWorkspace(options);
          formatSection('Workspace analysis (Phase 1–2)');
          const { context, spec, candidatesWithContent } = await runDiscoverPhases(workspacePath, {
            gapAnalysis: options.gapAnalysis !== false,
            maxCandidates: 15,
          });
          formatInfo(
            `Stack: ${context.analysis.primaryLanguage}/${context.analysis.framework ?? 'none'} | Existing skills: ${context.existingSkillNames.length} | Required topics: ${spec.requiredTopics.join(', ') || 'none'}`
          );
          if (spec.neededTopics.length > 0) {
            formatInfo(`Needed topics (gaps): ${spec.neededTopics.join(', ')}`);
          }
          console.log('');

          if (candidatesWithContent.length === 0) {
            formatInfo('No skill candidates found. Try adding a catalog or use skill add <source>.');
            return;
          }

          formatSection('Candidates (with security)');
          const tableData = candidatesWithContent.map((c) => {
            const compat = checkCursorCompatibility(c.content, c.parsed);
            return {
              Name: c.parsed?.name ?? c.inferredName,
              Description: (c.parsed?.description ?? '').substring(0, 40) + ((c.parsed?.description?.length ?? 0) > 40 ? '...' : ''),
              Security: c.securityReport.level,
              'Cursor OK': compat.compatible ? 'yes' : 'no',
            };
          });
          formatTable(tableData, ['Name', 'Description', 'Security', 'Cursor OK']);
          console.log('');

          if (options.dryRun) {
            formatInfo('Dry run: no skills will be added. Use --yes to add selected.');
            return;
          }

          const items = candidatesWithContent.map((c) => ({
            name: c.parsed?.name ?? c.inferredName,
            description: `${(c.parsed?.description ?? '').substring(0, 50)} [${c.securityReport.level}]`,
          }));
          const selectedNames = options.yes ? items.map((i) => i.name) : await confirmMultiSelect(items);
          if (selectedNames.length === 0) {
            formatInfo('None selected.');
            return;
          }

          const approved = candidatesWithContent.filter((c) =>
            selectedNames.includes(c.parsed?.name ?? c.inferredName)
          );
          const { added, skipped } = await addApprovedCandidates(workspacePath, approved, {
            allowIncompatible: options.allowIncompatible,
          });
          for (const p of added) formatSuccess(`Added: ${p}`);
          for (const s of skipped) formatWarning(`Skipped ${s.name}: ${s.reason}`);
        } catch (error: unknown) {
          formatError(`Failed to discover skills: ${toErrorMessage(error)}`);
          process.exit(1);
        }
      }
    );

  // Add all skills from a GitHub repo (clone → preview → approve selection → add)
  skillCmd
    .command('add-repo <owner/repo>')
    .description('Clone a repo, list all SKILL.md skills, preview and add selected to workspace')
    .option('--workspace <path>', 'Workspace path')
    .option('--branch <branch>', 'Branch or tag (default: main)', 'main')
    .option('--yes', 'Add all skills without prompting')
    .option('--dry-run', 'Show preview only, do not add')
    .action(
      async (
        ownerRepo: string,
        options: { workspace?: string; branch?: string; yes?: boolean; dryRun?: boolean }
      ) => {
        try {
          const workspacePath = resolveWorkspace(options);
          formatSection('Discovering skills from repo');
          formatInfo(`Repo: ${ownerRepo}  Branch: ${options.branch ?? 'main'}\n`);

          const entries = await discoverSkillsFromRepo(ownerRepo, { branch: options.branch });
          if (entries.length === 0) {
            formatInfo('No SKILL.md files found in the repo.');
            return;
          }

          const tableData = entries.map((e, i) => ({
            '#': String(i + 1),
            Name: e.name,
            Description: e.description.substring(0, 50) + (e.description.length > 50 ? '...' : ''),
            Path: e.relativePath,
          }));
          formatTable(tableData, ['#', 'Name', 'Description', 'Path']);
          console.log('');

          if (options.dryRun) {
            formatInfo('Dry run: no skills will be added. Use --yes to add all.');
            return;
          }

          const selectedNames =
            options.yes ? entries.map((e) => e.name) : await confirmMultiSelect(entries);
          if (selectedNames.length === 0) {
            formatInfo('None selected.');
            return;
          }

          const toAdd = entries.filter((e) => selectedNames.includes(e.name));
          for (const entry of toAdd) {
            const parsed = skillService.parseSkillContent(entry.content);
            const validation = skillService.validateSkillDefinition(parsed);
            if (!validation.valid) {
              formatInfo(`[${entry.name}] Validation: ${validation.errors.join('; ')} — adding anyway.`);
            }
            const skillFile = await skillService.addSkillFromContent(
              workspacePath,
              entry.content,
              entry.name
            );
            formatSuccess(`Added: ${skillFile}`);
          }
        } catch (error: unknown) {
          formatError(`Failed to add skills from repo: ${toErrorMessage(error)}`);
          process.exit(1);
        }
      }
    );

  // Validate a skill by name (parse and structure checks)
  skillCmd
    .command('validate <name>')
    .description('Validate an existing skill (parse and structure checks)')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output result as JSON')
    .action(async (name: string, options: { workspace?: string; json?: boolean }) => {
      try {
        const workspacePath = resolveWorkspace(options);
        const skills = await skillService.discoverSkills(workspacePath);
        const skill = skills.find((s) => s.name.toLowerCase() === name.toLowerCase());
        if (!skill) {
          formatError(`Skill "${name}" not found.`);
          process.exit(1);
        }
        const result = skillService.validateSkillDefinition(skill);
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
          return;
        }
        if (result.valid) {
          formatSuccess(`Skill "${name}" is valid.`);
        } else {
          formatInfo(`Skill "${name}" validation issues:\n  ${result.errors.join('\n  ')}`);
          process.exit(1);
        }
      } catch (error: unknown) {
        formatError(`Failed to validate skill: ${toErrorMessage(error)}`);
        process.exit(1);
      }
    });

  // Apply skill to context
  skillCmd
    .command('apply <name>')
    .description('Apply skill to current context')
    .option('--workspace <path>', 'Workspace path')
    .action(async (name, options) => {
      try {
        const workspacePath = resolveWorkspace(options);
        const skills = await skillService.discoverSkills(workspacePath);
        const skill = skills.find((s) => s.name.toLowerCase() === name.toLowerCase());

        if (!skill) {
          formatError(`Skill "${name}" not found`);
          process.exit(1);
        }

        const applied = skillService.applySkill(skill);
        console.log(applied);
      } catch (error: unknown) {
        formatError(`Failed to apply skill: ${toErrorMessage(error)}`);
        process.exit(1);
      }
    });
}
