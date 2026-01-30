/**
 * Skill CLI Commands
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import { skillService } from '../../services/skill.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { promises as fs } from 'fs';
import path from 'path';
import { logger } from '../../utils/logger.js';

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
          logger.info(JSON.stringify(skills, null, 2));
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
      } catch (error: any) {
        formatError(`Failed to list skills: ${error.message}`);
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
        logger.info(`\nDescription: ${skill.description}\n`);

        if (skill.instructions && skill.instructions.length > 0) {
          logger.info('Instructions:');
          skill.instructions.forEach((instruction) => {
            logger.info(`  - ${instruction}`);
          });
          logger.info('');
        }

        if (skill.commands && skill.commands.length > 0) {
          logger.info('Commands:');
          skill.commands.forEach((command) => {
            logger.info(`  - ${command}`);
          });
          logger.info('');
        }

        if (skill.scripts && skill.scripts.length > 0) {
          logger.info('Scripts:');
          skill.scripts.forEach((script) => {
            logger.info(`  - ${script}`);
          });
          logger.info('');
        }

        if (skill.triggers && skill.triggers.length > 0) {
          logger.info('Triggers:');
          skill.triggers.forEach((trigger) => {
            logger.info(`  - ${trigger}`);
          });
          logger.info('');
        }
      } catch (error: any) {
        formatError(`Failed to show skill: ${error.message}`);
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
          } catch (templateError: any) {
            formatError(`Failed to use template: ${templateError.message}`);
            process.exit(1);
          }
        } else {
          // Interactive creation
          const answers = await inquirer.prompt([
            {
              type: 'input',
              name: 'description',
              message: 'Skill description:',
              validate: (input) => input.length > 0 || 'Description is required',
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
      } catch (error: any) {
        formatError(`Failed to create skill: ${error.message}`);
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
        logger.info(applied);
      } catch (error: any) {
        formatError(`Failed to apply skill: ${error.message}`);
        process.exit(1);
      }
    });
}
