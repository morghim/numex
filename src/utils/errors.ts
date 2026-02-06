/**
 * Shared error-handling utilities
 *
 * These helpers let catch blocks use `unknown` instead of `any` while
 * keeping error-message extraction concise and consistent.
 */

/**
 * Extract a human-readable message from an unknown caught value.
 *
 * @example
 * ```ts
 * try { … } catch (err: unknown) {
 *   logger.error(`Failed: ${toErrorMessage(err)}`);
 * }
 * ```
 */
export function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return String(err);
}

/**
 * Coerce an unknown value into an Error instance.
 * If it already is one, returns it as-is. Otherwise wraps via `new Error(String(val))`.
 */
export function toError(val: unknown): Error {
  if (val instanceof Error) return val;
  return new Error(String(val));
}

/**
 * Extract stdout / stderr / message from a child-process exec error.
 *
 * `child_process.exec` rejects with an object that has optional `stdout`,
 * `stderr`, and `message` properties. This helper safely pulls them out.
 */
export function execErrorDetails(err: unknown): {
  stderr: string;
  stdout: string;
  message: string;
} {
  const e = err as { stderr?: Buffer | string; stdout?: Buffer | string; message?: string };
  const stderr = e?.stderr?.toString() ?? '';
  const stdout = e?.stdout?.toString() ?? '';
  const message = stderr || (err instanceof Error ? err.message : String(err));
  return { stderr, stdout, message };
}
