/**
 * Skill CLI Commands
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import { skillService } from '../../services/skill.service.js';
import { fetchRemoteContent } from '../../services/remote-fetch.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { showPreviewSummary, confirmApproval } from '../utils/approval.js';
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
        const workspacePath = options.workspace || process.cwd();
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
        formatError(`Failed to list skills: ${error instanceof Error ? error.message : String(error)}`);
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
        const workspacePath = options.workspace || process.cwd();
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
        formatError(`Failed to show skill: ${error instanceof Error ? error.message : String(error)}`);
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
        const workspacePath = options.workspace || process.cwd();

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
            formatError(`Failed to use template: ${templateError instanceof Error ? templateError.message : String(templateError)}`);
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
        formatError(`Failed to create skill: ${error instanceof Error ? error.message : String(error)}`);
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
        const workspacePath = options.workspace || process.cwd();
        const { content, inferredName, sourceUrl } = await fetchRemoteContent(source);

        const parsed = skillService.parseSkillContent(content);
        const name = parsed?.name || inferredName;
        const description = parsed?.description?.substring(0, 120) || '(no description)';
        const preview = `Name: ${name}\nSource: ${sourceUrl}\nDescription: ${description}${description.length >= 120 ? '...' : ''}`;
        showPreviewSummary(preview, 'Skill to add');

        const approved = await confirmApproval({
          yes: options.yes,
          dryRun: options.dryRun,
          message: 'Add this skill to the workspace?',
        });

        if (approved) {
          const skillFile = await skillService.addSkillFromContent(workspacePath, content, name);
          formatSuccess(`Added skill: ${skillFile}`);
        } else if (!options.dryRun) {
          formatInfo('Skipped.');
        }
      } catch (error: unknown) {
        formatError(`Failed to add skill: ${error instanceof Error ? error.message : String(error)}`);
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
        const workspacePath = options.workspace || process.cwd();
        const skills = await skillService.discoverSkills(workspacePath);
        const skill = skills.find((s) => s.name.toLowerCase() === name.toLowerCase());

        if (!skill) {
          formatError(`Skill "${name}" not found`);
          process.exit(1);
        }

        const applied = skillService.applySkill(skill);
        console.log(applied);
      } catch (error: unknown) {
        formatError(`Failed to apply skill: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });
}
