/**
 * Temporal workflow starter (DRY)
 * Single place for create client + get config + workflow.start.
 */

import { createTemporalClient } from './client.js';
import { getTemporalConfig } from '../config/temporal.config.js';
import { logger } from '../utils/logger.js';

export function workflowId(prefix: string, ...parts: (string | number)[]): string {
  return [prefix, ...parts, Date.now()].join('-');
}

/**
 * Build a deterministic workflow ID (no timestamp). Only one run per ID can be active;
 * starting again with the same ID throws WorkflowExecutionAlreadyStartedError.
 * Use for PR review / PR fix per repo+PR to dedupe concurrent runs.
 */
export function workflowIdDeterministic(prefix: string, ...parts: (string | number)[]): string {
  return [prefix, ...parts].join('-');
}

export interface StartWorkflowOptions<A extends unknown[]> {
  /** Workflow function (from temporal/workflows/*) */
  workflow: (...args: A) => Promise<unknown>;
  workflowId: string;
  args: A;
  taskQueue?: string;
}

/**
 * Start a Temporal workflow with shared client/config handling.
 */
export async function startTemporalWorkflow<A extends unknown[]>(
  options: StartWorkflowOptions<A>
): Promise<void> {
  const client = await createTemporalClient();
  const cfg = getTemporalConfig();
  const taskQueue = options.taskQueue ?? cfg.taskQueue;
  await client.workflow.start(options.workflow, {
    taskQueue,
    workflowId: options.workflowId,
    args: options.args,
  });
}

/** Result of startTemporalWorkflowIfNotRunning: started or already running. */
export type StartWorkflowResult = 'started' | 'already_running';

/**
 * Start a workflow with deterministic ID; if it is already running, catch
 * WorkflowExecutionAlreadyStartedError and return 'already_running' instead of throwing.
 */
export async function startTemporalWorkflowIfNotRunning<A extends unknown[]>(
  options: StartWorkflowOptions<A>
): Promise<StartWorkflowResult> {
  try {
    await startTemporalWorkflow(options);
    return 'started';
  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : '';
    const message = err instanceof Error ? err.message : String(err);
    if (name === 'WorkflowExecutionAlreadyStartedError' || message.includes('already started')) {
      logger.info('Workflow already running, skipping start', {
        workflowId: options.workflowId,
      });
      return 'already_running';
    }
    throw err;
  }
}
