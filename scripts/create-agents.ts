#!/usr/bin/env tsx
/**
 * Create Agents for Project
 * Creates default agents for a project
 */

import { createProjectDatabase } from '../src/database/db.js';
import { ProjectRepository } from '../src/database/repositories/project.repository.js';
import { AgentRepository, CreateAgentInput } from '../src/database/repositories/agent.repository.js';
import { setupAgents } from '../src/services/agent-setup.service.js';
import { codebaseAnalysisService } from '../src/services/codebase-analysis.service.js';

const workspacePath = '/workspaces/numrh-development-platform';

async function createAgents() {
  console.log('🤖 Creating Agents for Project\n');
  console.log('='.repeat(60) + '\n');

  const db = createProjectDatabase(workspacePath);
  await db.initialize();
  
  try {
    const projectRepo = new ProjectRepository(db);
    const projects = projectRepo.getAll();
    const project = projects.find(p => p.workspacePath === workspacePath);
    
    if (!project) {
      console.error('❌ Project not found');
      process.exit(1);
    }
    
    console.log(`✅ Project found: ${project.name}\n`);

    // Check if agents already exist
    const agentRepo = new AgentRepository(db);
    const existingAgents = agentRepo.getByProject(project.id);
    
    if (existingAgents.length > 0) {
      console.log(`ℹ️  ${existingAgents.length} agent(s) already exist:`);
      existingAgents.forEach(agent => {
        console.log(`   - ${agent.name} (${agent.type}) - ${agent.enabled ? 'enabled' : 'disabled'}`);
      });
      console.log('\n✅ Agents already configured');
      return;
    }

    // Analyze codebase to determine agents
    console.log('📊 Analyzing codebase...');
    const analysis = await codebaseAnalysisService.analyzeCodebase(workspacePath);
    console.log(`✅ Analysis complete\n`);

    // Setup agents based on analysis
    console.log('🔧 Setting up agents...');
    const agentSetups = await setupAgents(workspacePath, analysis);
    console.log(`✅ Found ${agentSetups.length} agent configuration(s)\n`);

    // Create agents in database
    console.log('💾 Creating agents in database...');
    for (const agentSetup of agentSetups) {
      const agentInput: CreateAgentInput = {
        projectId: project.id,
        type: agentSetup.type,
        name: agentSetup.name,
        description: agentSetup.description,
        enabled: agentSetup.enabled,
        capabilities: agentSetup.capabilities,
        specializations: agentSetup.specializations,
        filePatterns: agentSetup.filePatterns,
        fileMappings: agentSetup.fileMappings,
        labels: agentSetup.labels,
        promptConfig: agentSetup.prompt,
        validationConfig: agentSetup.validation,
        limitsConfig: agentSetup.limits,
      };

      const agent = agentRepo.create(agentInput);
      console.log(`   ✅ Created: ${agent.name} (${agent.type})`);
    }

    console.log(`\n✅ Successfully created ${agentSetups.length} agent(s)!`);
  } finally {
    db.close();
  }
}

createAgents().catch((error) => {
  console.error('❌ Failed:', error);
  if (error.stack) console.error(error.stack);
  process.exit(1);
});
