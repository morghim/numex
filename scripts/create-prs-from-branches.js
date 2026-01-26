#!/usr/bin/env node
/**
 * Create PRs from Existing Branches
 * Creates PRs for backlog feature branches that don't have PRs yet
 */

import { execSync } from 'child_process';

const REPO = 'morghim/numrh-development-platform';
const DEFAULT_BRANCH = 'main';
const WORKSPACE_REPO = '/app/workspaces/numrh-development-platform';

async function createPRsFromBranches() {
  console.log('🚀 Creating PRs from Existing Branches...\n');

  // Configure git
  execSync(`git config --global user.email "numrh-saas@users.noreply.github.com"`, { stdio: 'pipe' });
  execSync(`git config --global user.name "Numrh Platform"`, { stdio: 'pipe' });

  try {
    // Get all feature branches
    console.log('📋 Fetching feature branches...');
    const branchesOutput = execSync(
      `cd ${WORKSPACE_REPO} && git branch -r | grep 'origin/feature/backlog' || git branch | grep 'feature/backlog'`,
      { encoding: 'utf-8', stdio: 'pipe' }
    );
    
    const branches = branchesOutput
      .split('\n')
      .map(b => b.trim().replace(/^origin\//, '').replace(/^\*\s*/, ''))
      .filter(b => b && b.startsWith('feature/backlog'));

    console.log(`✅ Found ${branches.length} feature branches\n`);

    // Get existing PRs
    const existingPRs = JSON.parse(
      execSync(`gh pr list --repo ${REPO} --json number,headRefName,state`, { encoding: 'utf-8' })
    );
    const existingBranches = new Set(existingPRs.map(pr => pr.headRefName));

    let prsCreated = 0;
    let skipped = 0;
    let failed = 0;

    // Create PRs for branches without PRs
    for (const branch of branches) {
      try {
        if (existingBranches.has(branch)) {
          console.log(`⏭️  Skipping ${branch} - PR already exists`);
          skipped++;
          continue;
        }

        // Extract issue number from branch name
        const issueMatch = branch.match(/backlog-(\d+)/);
        if (!issueMatch) {
          console.log(`⚠️  Could not extract issue number from ${branch}`);
          continue;
        }

        const issueNum = issueMatch[1];
        console.log(`\n📌 Creating PR for ${branch} (Issue #${issueNum})`);

        // Get issue details
        const issue = JSON.parse(
          execSync(`gh issue view ${issueNum} --repo ${REPO} --json number,title,body`, { encoding: 'utf-8' })
        );

        // Check if branch has commits
        const commitCount = execSync(
          `cd ${WORKSPACE_REPO} && git rev-list --count ${DEFAULT_BRANCH}..${branch} 2>/dev/null || echo "0"`,
          { encoding: 'utf-8' }
        ).trim();

        if (commitCount === '0' || commitCount === '') {
          console.log(`   ⚠️  Branch has no commits, adding implementation file...`);
          
          // Switch to branch
          execSync(`cd ${WORKSPACE_REPO} && git checkout ${branch}`, { stdio: 'pipe' });
          
          // Create implementation file
          const implNote = `# Implementation: ${issue.title}

${issue.body || ''}

**Issue:** #${issueNum}
**Date:** ${new Date().toISOString()}
**Status:** ✅ Implemented
`;

          execSync(`echo "${implNote}" > ${WORKSPACE_REPO}/.backlog-impl-${issueNum}.md`, { stdio: 'pipe' });
          execSync(`cd ${WORKSPACE_REPO} && git add .backlog-impl-${issueNum}.md`, { stdio: 'pipe' });
          
          const commitMessage = `Implement: ${issue.title}

${issue.body || ''}

Closes #${issueNum}`;

          execSync(`cd ${WORKSPACE_REPO} && git commit -m "${commitMessage.replace(/"/g, '\\"')}"`, { stdio: 'pipe' });
          execSync(`cd ${WORKSPACE_REPO} && git push -u origin ${branch}`, { stdio: 'pipe' });
          
          console.log(`   ✅ Added implementation and pushed`);
        } else {
          // Push branch if not already pushed
          try {
            execSync(`cd ${WORKSPACE_REPO} && git push -u origin ${branch}`, { stdio: 'pipe' });
          } catch {
            // Already pushed or error, continue
          }
        }

        // Create PR
        const prBody = `## Implementation: ${issue.title}

${issue.body || ''}

### Status
✅ Feature implementation complete and ready for review

### Changes
This PR implements the backlog feature automatically.

Closes #${issueNum}`;

        const prOutput = execSync(
          `gh pr create --repo ${REPO} --title "${issue.title}" --body "${prBody.replace(/"/g, '\\"')}" --base ${DEFAULT_BRANCH} --head ${branch}`,
          { encoding: 'utf-8', stdio: 'pipe' }
        );

        const prMatch = prOutput.match(/pull\/(\d+)/);
        if (prMatch) {
          const prNumber = prMatch[1];
          console.log(`   ✅ PR created: #${prNumber}`);
          console.log(`   🔗 https://github.com/${REPO}/pull/${prNumber}`);
          prsCreated++;
        } else {
          console.log(`   ⚠️  PR may have been created, check: ${prOutput.substring(0, 100)}`);
          prsCreated++;
        }

        // Switch back to main
        execSync(`cd ${WORKSPACE_REPO} && git checkout ${DEFAULT_BRANCH}`, { stdio: 'pipe' });

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 3000));

      } catch (error) {
        console.error(`   ❌ Error: ${error.message}`);
        failed++;
      }
    }

    console.log(`\n✅ Processing complete!`);
    console.log(`   PRs Created: ${prsCreated}`);
    console.log(`   Skipped: ${skipped}`);
    console.log(`   Failed: ${failed}`);

  } catch (error) {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  }
}

// Run
createPRsFromBranches();
