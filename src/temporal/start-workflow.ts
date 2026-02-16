/**
 * Temporal workflow starter (DRY)
 * Single place for create client + get config + workflow.start.
 */

import { createTemporalClient } from './client.js';
import { getTemporalConfig } from '../config/temporal.config.js';

export function workflowId(prefix: string, ...parts: (string | number)[]): string {
  return [prefix, ...parts, Date.now()].join('-');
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
