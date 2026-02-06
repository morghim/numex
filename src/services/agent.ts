/**
 * Agent Process Service (Backward Compatibility Shim)
 *
 * This file re-exports from agent-process.service.ts.
 * Existing imports from './services/agent.js' continue to work.
 *
 * @deprecated Import from './services/agent-process.service.js' for new code.
 */

export {
  AgentProcessService as AgentService,
  agentProcessService as agentService,
  agentProcessService,
} from './agent-process.service.js';

export type { AgentStreamEvent } from './agent-process.service.js';
