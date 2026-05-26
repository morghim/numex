/**
 * Workflow-safe activity option presets for proxyActivities.
 * This module must not import anything except type-only from @temporalio/workflow
 * so it remains safe for the Temporal workflow sandbox.
 *
 * Use: proxyActivities<typeof activities>({ ...workflowOptions.short1mRetry2 })
 */

export const workflowOptions = {
  /** 1 minute only - default retry (e.g. dependency-resolution) */
  short1m: {
    startToCloseTimeout: '1 minute' as const,
  },
  /** 1 minute, 2 retries - for quick task/todo/validation activities */
  short1mRetry2: {
    startToCloseTimeout: '1 minute' as const,
    retry: { maximumAttempts: 2 },
  },
  /** 1 minute, 3 retries - for validation/task updates */
  short1mRetry3: {
    startToCloseTimeout: '1 minute' as const,
    retry: { maximumAttempts: 3 },
  },
  /** 1 minute, no retry - fail fast */
  short1mNoRetry: {
    startToCloseTimeout: '1 minute' as const,
    retry: { maximumAttempts: 1 },
  },
  /** 1 minute, no retry with explicit comment */
  short1mFailFast: {
    startToCloseTimeout: '1 minute' as const,
    retry: { maximumAttempts: 1 },
  },
  /** 2 minutes, 2 retries */
  medium2mRetry2: {
    startToCloseTimeout: '2 minutes' as const,
    retry: { maximumAttempts: 2 },
  },
  /** 2 minutes, 1 retry */
  medium2mRetry1: {
    startToCloseTimeout: '2 minutes' as const,
    retry: { maximumAttempts: 1 },
  },
  /** 5 minutes, 2 retries - github / agent workspace */
  medium5mRetry2: {
    startToCloseTimeout: '5 minutes' as const,
    retry: { maximumAttempts: 2 },
  },
  /** 5 minutes, 1 retry */
  medium5mRetry1: {
    startToCloseTimeout: '5 minutes' as const,
    retry: { maximumAttempts: 1 },
  },
  /** 10 minutes, 2 retries, 5s initial - github in PR workflows */
  long10mRetry2: {
    startToCloseTimeout: '10 minutes' as const,
    retry: { maximumAttempts: 2, initialInterval: '5s' as const },
  },
  /** 12 minutes, 1 retry - build checks */
  long12mRetry1: {
    startToCloseTimeout: '12 minutes' as const,
    retry: { maximumAttempts: 1 },
  },
  /** 15 minutes, 1 retry - build */
  long15mRetry1: {
    startToCloseTimeout: '15 minutes' as const,
    retry: { maximumAttempts: 1 },
  },
  /** 10 minutes, 3 retries with backoff (1s initial, 2x) - backlog processor */
  long10mRetry3Backoff: {
    startToCloseTimeout: '10 minutes' as const,
    retry: {
      initialInterval: '1s' as const,
      backoffCoefficient: 2,
      maximumAttempts: 3,
    },
  },
  /** 30 minutes, 1 retry - long agent runs */
  long30mRetry1: {
    startToCloseTimeout: '30 minutes' as const,
    retry: { maximumAttempts: 1 },
  },
  /** 2 minutes, 3 retries - task scheduler getReadyTasks */
  medium2mRetry3: {
    startToCloseTimeout: '2 minutes' as const,
    retry: { maximumAttempts: 3 },
  },
  /** 5 minutes, 3 retries with backoff - github sync */
  medium5mRetry3Backoff: {
    startToCloseTimeout: '5 minutes' as const,
    retry: {
      initialInterval: '10s',
      maximumAttempts: 3,
      backoffCoefficient: 2,
    },
  },
} as const;
