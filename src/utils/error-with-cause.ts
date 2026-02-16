/**
 * Create an Error with a cause (for runtimes/TS libs that don't support new Error(msg, { cause })).
 */
export function errorWithCause(message: string, cause: unknown): Error {
  const err = new Error(message);
  (err as Error & { cause?: unknown }).cause = cause;
  return err;
}
