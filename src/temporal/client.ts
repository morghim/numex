/**
 * Temporal Client
 * Factory for creating Temporal clients
 */

import { Client } from '@temporalio/client';
import { createTemporalConnection, getTemporalConfig, getProjectTemporalConfig } from '../config/temporal.config.js';

/**
 * Create default Temporal client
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
 * Create project-specific Temporal client
 */
export async function createProjectTemporalClient(projectId: string): Promise<Client> {
  const connection = await createTemporalConnection();
  const config = getProjectTemporalConfig(projectId);

  return new Client({
    connection,
    namespace: config.namespace,
  });
}
