/**
 * Agent Setup Service
 * Creates agent configurations from codebase analysis
 */

import { CodebaseAnalysis } from './codebase-analysis.service.js';
import { logger } from '../utils/logger.js';
import { defaultAgentConfigs, AgentConfig } from '../config/agent-defaults.config.js';
import { skillService } from './skill.service.js';

export interface AgentSetup {
  type: string;
  name: string;
  description: string;
  enabled: boolean;
  fileMappings: string[];
  capabilities: AgentConfig['capabilities'];
  specializations: string[];
  filePatterns: string[];
  labels: string[];
  prompt: AgentConfig['prompt'];
  knowledge: AgentConfig['knowledge'];
  validation: AgentConfig['validation'];
  limits: AgentConfig['limits'];
  skills?: string[]; // Skill names/references
}

/**
 * Setup agents based on codebase analysis
 * This will be used to create agents in the database during project initialization
 */
export async function setupAgents(
  workspacePath: string,
  analysis: CodebaseAnalysis
): Promise<AgentSetup[]> {
  const agents: AgentSetup[] = [];

  // Discover skills in workspace
  const discoveredSkills = await skillService.discoverSkills(workspacePath);
  logger.info(`✅ Discovered ${discoveredSkills.length} skill(s) during agent setup`);

  // Create orchestrator agent (always)
  const orchestratorConfig = defaultAgentConfigs.orchestrator;
  const orchestrator: AgentSetup = {
    type: orchestratorConfig.type,
    name: orchestratorConfig.name,
    description: orchestratorConfig.description,
    enabled: true,
    fileMappings: [],
    capabilities: orchestratorConfig.capabilities,
    specializations: orchestratorConfig.specializations,
    filePatterns: orchestratorConfig.filePatterns,
    labels: orchestratorConfig.labels,
    prompt: orchestratorConfig.prompt,
    knowledge: orchestratorConfig.knowledge,
    validation: orchestratorConfig.validation,
    limits: orchestratorConfig.limits,
  };
  agents.push(orchestrator);

  // Create agents based on analysis suggestions
  for (const agentType of analysis.suggestions.agents) {
    if (agentType === 'orchestrator') continue;

    const defaultConfig = defaultAgentConfigs[agentType] || defaultAgentConfigs.generic;
    const fileMappings = analysis.suggestions.fileMappings[agentType] || [];

    // Generate file patterns from actual file mappings
    const filePatterns = fileMappings.length > 0
      ? fileMappings.map((f) => {
          // Convert file path to glob pattern
          // e.g., "src/api/users.ts" -> "**/api/**/*.ts" or "**/users.ts"
          const dir = f.split('/').slice(0, -1).join('/');
          const ext = f.split('.').pop();
          if (dir) {
            return `**/${dir}/**/*.${ext}`;
          }
          return `**/*.${ext}`;
        })
      : defaultConfig.filePatterns;

    // Remove duplicate patterns
    const uniquePatterns = Array.from(new Set(filePatterns));

    // Match skills to agent type
    const matchedSkills = skillService.matchSkillsToTask(
      discoveredSkills,
      agentType,
      defaultConfig.description
    );
    const skillNames = matchedSkills
      .filter((m) => m.score >= 5)
      .map((m) => m.skill.name);

    const agent: AgentSetup = {
      type: agentType,
      name: defaultConfig.name,
      description: defaultConfig.description,
      enabled: true,
      fileMappings, // Actual files from codebase
      capabilities: defaultConfig.capabilities,
      specializations: defaultConfig.specializations,
      filePatterns: uniquePatterns, // Generated patterns
      labels: defaultConfig.labels,
      prompt: {
        ...defaultConfig.prompt,
        // Enhance system prompt with project-specific info
        systemPrompt: `${defaultConfig.prompt.systemPrompt}\n\nProject context: This is a ${analysis.framework || analysis.primaryLanguage} project${analysis.backendPackageManager ? ` (${analysis.backendPackageManager})` : ''}${analysis.packageManager !== 'unknown' ? `; package manager: ${analysis.packageManager}` : ''}.`,
      },
      knowledge: defaultConfig.knowledge,
      validation: defaultConfig.validation,
      limits: defaultConfig.limits,
      skills: skillNames,
    };

    agents.push(agent);
  }

  return agents;
}

/**
 * Get agent configuration for a specific type
 */
export function getAgentConfig(agentType: string): AgentConfig | null {
  return defaultAgentConfigs[agentType] || null;
}

/**
 * Validate agent setup
 */
export function validateAgentSetup(agent: AgentSetup): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!agent.type) {
    errors.push('Agent type is required');
  }

  if (!agent.name) {
    errors.push('Agent name is required');
  }

  if (!agent.prompt?.systemPrompt) {
    errors.push('Agent system prompt is required');
  }

  if (agent.limits.maxConcurrentTasks < 1) {
    errors.push('Max concurrent tasks must be at least 1');
  }

  if (agent.limits.timeout < 0) {
    errors.push('Timeout must be positive');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
