/**
 * Application Ports (Phase 2)
 * Interfaces for external systems. Infrastructure implements these;
 * application and domain depend only on the interfaces.
 */

export type { IWorkspaceResolver, ResolvedWorkspace } from './IWorkspaceResolver.js';
export type { IAgentRuntime, SpawnAgentOptions, SpawnAgentResult } from './IAgentRuntime.js';
export type { ITodoRepositoryFactory } from './ITodoRepositoryFactory.js';
