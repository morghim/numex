#!/usr/bin/env tsx
/**
 * Test Agent Workspaces
 * Creates agent-specific workspaces and tests isolation
 */

import { agentWorkspaceService } from '../../src/services/agent-workspace.service';
import { agentService } from '../../src/services/agent.service';
import { taskService } from '../../src/services/task.service';
import { projectService } from '../../src/services/project.service';

const workspacePath = '/home/github/numrh-platform';

async function testAgentWorkspaces() {
  console.log('🧪 Testing Agent-Specific Workspaces\n');
  console.log('=' .repeat(60) + '\n');

  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    console.error('❌ Project not found');
    process.exit(1);
  }

  // Get agents
  const agents = await agentService.getAgents(workspacePath, true);
  console.log(`🤖 Found ${agents.length} agents\n`);

  // Get some tasks
  const tasks = await taskService.getTasksByProject(workspacePath);
  const assignedTasks = tasks.filter(t => t.agent && t.agent.id).slice(0, 3);
  
  if (assignedTasks.length === 0) {
    console.log('⚠️  No assigned tasks found. Creating test workspaces...\n');
    
    // Create workspaces for first 3 agents
    for (let i = 0; i < Math.min(3, agents.length); i++) {
      const agent = agents[i];
      const testTaskId = `test-task-${Date.now()}-${i}`;
      
      console.log(`📸 Creating workspace for ${agent.name} (${agent.type})...`);
      try {
        const agentWorkspace = await agentWorkspaceService.createAgentWorkspace(
          workspacePath,
          agent.id,
          agent.type,
          testTaskId
        );
        console.log(`✅ Workspace created: ${agentWorkspace}`);
        
        const info = await agentWorkspaceService.getWorkspaceInfo(agentWorkspace);
        console.log(`   Files: ${info.fileCount}`);
        console.log(`   Size: ${(info.size / 1024 / 1024).toFixed(2)} MB\n`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error(`❌ Failed: ${errorMessage}\n`);
      }
    }
  } else {
    console.log(`📋 Testing with ${assignedTasks.length} assigned tasks\n`);
    
    // Create workspaces for assigned tasks
    for (const task of assignedTasks) {
      if (!task.agent) continue;
      
      const agent = agents.find(a => a.id === task.agent!.id);
      if (!agent) continue;
      
      console.log(`📸 Creating workspace for ${agent.name} (${agent.type})`);
      console.log(`   Task: ${task.title.substring(0, 50)}...`);
      
      try {
        // Check if workspace already exists
        let agentWorkspace = await agentWorkspaceService.getAgentWorkspace(
          workspacePath,
          agent.id,
          agent.type,
          task.id
        );
        
        if (agentWorkspace) {
          console.log(`   ✅ Workspace already exists: ${agentWorkspace}`);
        } else {
          // Create new workspace
          agentWorkspace = await agentWorkspaceService.createAgentWorkspace(
            workspacePath,
            agent.id,
            agent.type,
            task.id,
            task.sessionId || undefined
          );
          console.log(`   ✅ Workspace created: ${agentWorkspace}`);
        }
        
        const info = await agentWorkspaceService.getWorkspaceInfo(agentWorkspace);
        console.log(`   Files: ${info.fileCount}`);
        console.log(`   Size: ${(info.size / 1024 / 1024).toFixed(2)} MB\n`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error(`   ❌ Failed: ${errorMessage}\n`);
      }
    }
  }

  // List all workspaces
  console.log('📋 Listing all agent workspaces:\n');
  const allWorkspaces = await agentWorkspaceService.listAgentWorkspaces(workspacePath);
  
  if (allWorkspaces.length === 0) {
    console.log('   No agent workspaces found');
  } else {
    console.log(`   Found ${allWorkspaces.length} agent workspaces:\n`);
    
    for (const wsPath of allWorkspaces) {
      const info = await agentWorkspaceService.getWorkspaceInfo(wsPath);
      const name = wsPath.split('/').pop() || wsPath;
      console.log(`   - ${name}`);
      console.log(`     Path: ${wsPath}`);
      console.log(`     Files: ${info.fileCount}, Size: ${(info.size / 1024 / 1024).toFixed(2)} MB\n`);
    }
  }

  console.log('=' .repeat(60));
  console.log('✅ Agent workspace test completed!');
  console.log('\n📋 View workspaces with:');
  console.log('   npm run cli workspace list -- --workspace /home/github/numrh-platform');
}

testAgentWorkspaces().catch((error) => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});
