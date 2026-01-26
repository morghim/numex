/**
 * Temporal Configuration
 * Handles Temporal connection and configuration
 */

import { Connection, Client } from '@temporalio/client';

export interface TemporalConfig {
  address: string;
  namespace: string;
  taskQueue: string;
}

export interface TemporalTimeoutConfig {
  agentActivityTimeoutMs: number;
  agentProcessTimeoutMs: number;
}

const DEFAULT_AGENT_ACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_AGENT_PROCESS_TIMEOUT_MS = 10 * 60 * 1000;

function parseTimeoutMs(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Get Temporal configuration from environment variables
 */
export function getTemporalConfig(): TemporalConfig {
  return {
    address: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
    namespace: process.env.TEMPORAL_NAMESPACE || 'default',
    taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
  };
}

/**
 * Get Temporal timeouts from environment variables
 */
export function getTemporalTimeoutConfig(): TemporalTimeoutConfig {
  return {
    agentActivityTimeoutMs: parseTimeoutMs(
      process.env.TEMPORAL_AGENT_ACTIVITY_TIMEOUT_MS,
      DEFAULT_AGENT_ACTIVITY_TIMEOUT_MS
    ),
    agentProcessTimeoutMs: parseTimeoutMs(
      process.env.TEMPORAL_AGENT_PROCESS_TIMEOUT_MS,
      DEFAULT_AGENT_PROCESS_TIMEOUT_MS
    ),
  };
}

/**
 * Create Temporal connection
 */
export async function createTemporalConnection(): Promise<Connection> {
  const config = getTemporalConfig();
  
  try {
    const connection = await Connection.connect({
      address: config.address,
      // Add TLS config if needed
      tls: process.env.TEMPORAL_TLS_ENABLED === 'true' ? {
        clientCertPair: {
          crt: Buffer.from(process.env.TEMPORAL_TLS_CERT_PATH || ''),
          key: Buffer.from(process.env.TEMPORAL_TLS_KEY_PATH || ''),
        },
      } : undefined,
    });
    
    return connection;
  } catch (error) {
    throw new Error(`Failed to connect to Temporal at ${config.address}: ${error}`);
  }
}

/**
 * Create Temporal client
 */
export async function createTemporalClient(): Promise<Client> {
  const connection = await createTemporalConnection();
  const config = getTemporalConfig();
  
  return new Client({
    connection,
    namespace: config.namespace,
  });
}

/**
 * Get project-specific Temporal config
 */
export function getProjectTemporalConfig(projectId: string): TemporalConfig {
  const baseConfig = getTemporalConfig();
  return {
    ...baseConfig,
    namespace: `${baseConfig.namespace}-${projectId}`,
    taskQueue: `${baseConfig.taskQueue}-${projectId}`,
  };
}
