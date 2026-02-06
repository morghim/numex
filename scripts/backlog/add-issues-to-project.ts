#!/usr/bin/env tsx
/**
 * Add Issues to GitHub Project "numrh platform development"
 * Adds the 5 feature enhancement issues to the GitHub project
 */

import { execCommand } from '../../src/utils/shell';
import { escapeShell } from '../../src/utils/shell';

const repo = 'morghim/numrh-platform';
const projectName = 'numrh platform development';
const issueNumbers = [179, 180, 181, 182, 183];

async function addIssuesToProject() {
  console.log('📋 Adding Issues to GitHub Project\n');
  console.log('=' .repeat(60) + '\n');
  console.log(`Project: ${projectName}`);
  console.log(`Repository: ${repo}\n`);

  // Step 1: Find project by name
  console.log('🔍 Finding GitHub Project...');
  try {
    const projectsResult = await execCommand(`gh project list --owner morghim --format json`);
    const projectsData = JSON.parse(projectsResult.stdout);
    const projects = projectsData.projects || projectsData;
    
    const project = projects.find((p: any) => 
      p.title.toLowerCase() === projectName.toLowerCase() ||
      p.title.toLowerCase().includes('numrh platform development') ||
      p.title.toLowerCase().includes('numrh platform')
    );

    if (!project) {
      console.error('❌ Project not found');
      console.log('\nAvailable projects:');
      projects.forEach((p: any) => {
        console.log(`   - ${p.title} (ID: ${p.id}, Number: ${p.number})`);
      });
      process.exit(1);
    }

    console.log(`✅ Found project: ${project.title}`);
    console.log(`   Project ID: ${project.id}`);
    console.log(`   Project Number: ${project.number}\n`);

    // Use project number with owner for the command
    const projectNumber = project.number;
    const owner = project.owner.login;

    // Step 2: Add each issue to project
    console.log(`🚀 Adding ${issueNumbers.length} issues to project...\n`);

    const results: Array<{ success: boolean; issueNumber: number; error?: string }> = [];

    for (const issueNumber of issueNumbers) {
      try {
        console.log(`📝 Adding issue #${issueNumber}...`);

        // Get issue details first
        const issueResult = await execCommand(`gh issue view ${issueNumber} --repo ${repo} --json id,number,title,url`);
        const issue = JSON.parse(issueResult.stdout);

        // Add item to project using issue URL
        const issueUrl = `https://github.com/${repo}/issues/${issue.number}`;
        const addCmd = `gh project item-add ${projectNumber} --owner ${owner} --url ${issueUrl}`;
        await execCommand(addCmd);

        console.log(`   ✅ Added issue #${issueNumber}: ${issue.title}`);

        // Try to set to backlog status if status field exists
        try {
          // Get project fields to find status field
          const fieldsResult = await execCommand(`gh project view ${projectNumber} --owner ${owner} --format json`);
          const projectData = JSON.parse(fieldsResult.stdout);
          
          // Try to find backlog option and set it
          // This is optional - if it fails, issue is still added to project
          console.log(`   📥 Attempting to set to backlog...`);
          // Note: This might fail if status field doesn't exist or backlog option isn't available
        } catch (statusError) {
          // Ignore status setting errors - issue is still added to project
          console.log(`   ℹ️  Issue added to project (status setting skipped)`);
        }

        results.push({ success: true, issueNumber });
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error(`   ❌ Failed: ${errorMessage}`);
        results.push({ success: false, issueNumber, error: errorMessage });
      }
      console.log();

      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    // Summary
    console.log('=' .repeat(60));
    console.log('📊 Summary\n');

    const successCount = results.filter(r => r.success).length;
    const failCount = results.filter(r => !r.success).length;

    console.log(`✅ Successfully added: ${successCount} issue(s)`);
    if (failCount > 0) {
      console.log(`❌ Failed to add: ${failCount} issue(s)\n`);
      results.filter(r => !r.success).forEach((r) => {
        console.log(`   Issue #${r.issueNumber}: ${r.error}`);
      });
    }

    if (successCount > 0) {
      console.log('\n📋 Added issues:');
      results.filter(r => r.success).forEach((r) => {
        console.log(`   - Issue #${r.issueNumber}: https://github.com/${repo}/issues/${r.issueNumber}`);
      });
    }

    console.log(`\n🔗 Project URL: https://github.com/users/morghim/projects/${project.number}`);
    console.log('\n' + '=' .repeat(60));
    console.log('✅ Issues added to project!');
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('❌ Failed:', errorMessage);
    process.exit(1);
  }
}

addIssuesToProject().catch((error) => {
  console.error('❌ Failed to add issues to project:', error);
  process.exit(1);
});
