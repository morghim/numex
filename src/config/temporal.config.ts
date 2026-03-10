/**
 * Temporal Configuration
 * Handles Temporal connection and configuration
 */

import { Connection, Client } from '@temporalio/client';
import { hostname } from 'os';
import { readFile } from 'fs/promises';

export interface TemporalConfig {
  address: string;
  namespace: string;
  taskQueue: string;
}

export interface TemporalTimeoutConfig {
  agentActivityTimeoutMs: number;
  agentProcessTimeoutMs: number;
  /** Verify-fix loop: build step timeout (ms). Default 10 min. */
  verifyBuildTimeoutMs: number;
  /** Verify-fix loop: lint step timeout (ms). Default 5 min. */
  verifyLintTimeoutMs: number;
}

/**
 * Worker scaling configuration.
 *
 * These settings control how Temporal distributes workflow and activity tasks
 * across multiple worker instances. The defaults are tuned for multi-worker
 * deployments where each worker should receive an even share of work.
 *
 * Key concepts:
 * - **identity**: Unique string per worker so Temporal can distinguish replicas.
 * - **stickyQueueScheduleToStartTimeout**: How long Temporal waits for the
 *   "sticky" (cached) worker before falling back to any available worker.
 *   A short value (e.g. 5s) ensures fast failover and better distribution.
 * - **workflowThreadPoolSize**: Number of V8 isolates for concurrent workflow
 *   task execution per worker.
 * - **maxConcurrentActivityTaskExecutions**: Cap on concurrent activity tasks
 *   per worker. Prevents a single worker from hogging all work.
 * - **maxConcurrentWorkflowTaskExecutions**: Cap on concurrent workflow tasks
 *   per worker.
 */
export interface TemporalWorkerScalingConfig {
  /** Unique identity for this worker instance (appears in Temporal UI) */
  identity: string;
  /** Sticky queue timeout — short value improves multi-worker distribution (default: '5s') */
  stickyQueueScheduleToStartTimeout: string;
  /** Number of V8 isolates for workflow execution (default: 4) */
  workflowThreadPoolSize: number;
  /** Max concurrent activity tasks per worker (default: 10) */
  maxConcurrentActivityTaskExecutions: number;
  /** Max concurrent workflow tasks per worker (default: 6) */
  maxConcurrentWorkflowTaskExecutions: number;
}

const DEFAULT_AGENT_ACTIVITY_TIMEOUT_MS = 90 * 60 * 1000; // 90 minutes
const DEFAULT_AGENT_PROCESS_TIMEOUT_MS = 90 * 60 * 1000;  // 90 minutes
const DEFAULT_VERIFY_BUILD_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_VERIFY_LINT_TIMEOUT_MS = 5 * 60 * 1000;

function parseTimeoutMs(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = parseInt(value || '', 10);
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
    verifyBuildTimeoutMs: parseTimeoutMs(
      process.env.VERIFY_BUILD_TIMEOUT_MS,
      DEFAULT_VERIFY_BUILD_TIMEOUT_MS
    ),
    verifyLintTimeoutMs: parseTimeoutMs(
      process.env.VERIFY_LINT_TIMEOUT_MS,
      DEFAULT_VERIFY_LINT_TIMEOUT_MS
    ),
  };
}

/**
 * Build a unique worker identity string.
 *
 * Temporal uses this to distinguish workers in the UI and for sticky queue
 * routing. When running multiple replicas (Docker Swarm / Compose scale) each
 * replica MUST have a distinct identity so Temporal treats them as separate
 * pollers on the same task queue.
 *
 * Priority: TEMPORAL_WORKER_IDENTITY env > WORKER_INSTANCE env + hostname > hostname + pid
 */
function buildWorkerIdentity(): string {
  if (process.env.TEMPORAL_WORKER_IDENTITY) {
    return process.env.TEMPORAL_WORKER_IDENTITY;
  }
  const host = hostname();
  const instance = process.env.WORKER_INSTANCE;
  if (instance) {
    return `worker-${instance}@${host}`;
  }
  return `worker-${process.pid}@${host}`;
}

/**
 * Get worker scaling configuration from environment variables.
 *
 * All values can be overridden via env vars for tuning without code changes.
 */
export function getWorkerScalingConfig(): TemporalWorkerScalingConfig {
  return {
    identity: buildWorkerIdentity(),
    stickyQueueScheduleToStartTimeout:
      process.env.TEMPORAL_STICKY_QUEUE_TIMEOUT || '5s',
    workflowThreadPoolSize: parsePositiveInt(
      process.env.TEMPORAL_WORKFLOW_THREAD_POOL_SIZE,
      4
    ),
    maxConcurrentActivityTaskExecutions: parsePositiveInt(
      process.env.TEMPORAL_MAX_CONCURRENT_ACTIVITIES,
      10
    ),
    maxConcurrentWorkflowTaskExecutions: parsePositiveInt(
      process.env.TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS,
      6
    ),
  };
}

/**
 * Create Temporal connection
 */
export async function createTemporalConnection(): Promise<Connection> {
  const config = getTemporalConfig();
  
  try {
    let tls:
      | {
          clientCertPair: {
            crt: Buffer;
            key: Buffer;
          };
        }
      | undefined;

    if (process.env.TEMPORAL_TLS_ENABLED === 'true') {
      const certPath = process.env.TEMPORAL_TLS_CERT_PATH;
      const keyPath = process.env.TEMPORAL_TLS_KEY_PATH;
      if (!certPath || !keyPath) {
        throw new Error('TEMPORAL_TLS_CERT_PATH and TEMPORAL_TLS_KEY_PATH are required when TEMPORAL_TLS_ENABLED=true');
      }
      tls = {
        clientCertPair: {
          crt: await readFile(certPath),
          key: await readFile(keyPath),
        },
      };
    }

    const connection = await Connection.connect({
      address: config.address,
      tls,
    });
    
    return connection;
  } catch (error) {
    const err = new Error(`Failed to connect to Temporal at ${config.address}: ${error}`);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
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
