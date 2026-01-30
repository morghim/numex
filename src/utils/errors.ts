/**
 * Centralized API error types and classes.
 *
 * Use in API layer: throw `new ApiError(message, statusCode, code)` for known
 * HTTP errors; in catch use `toApiError(err, message, statusCode, code)` and
 * throw (or pass to next()) so the error-handler middleware returns consistent
 * JSON. See docs/CATCH_THROW_NORMALIZATION.md.
 */

export interface ApiErrorResponse {
  error: string;
  message?: string;
  code?: string;
  details?: Record<string, unknown>;
  stack?: string;
}

export class ApiError extends Error {
  statusCode: number;
  code?: string;
  details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: number = 500,
    code?: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Type guard for ApiError
 */
export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

/**
 * Normalize unknown errors to ApiError for API layer.
 * Use in catch blocks so the error-handler middleware can respond consistently.
 * The error-handler logs the error; log request-scoped context before throwing if needed.
 */
export function toApiError(
  err: unknown,
  defaultMessage: string = 'Internal server error',
  statusCode: number = 500,
  code?: string
): ApiError {
  if (err instanceof ApiError) {
    return err;
  }
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : defaultMessage;
  return new ApiError(message, statusCode, code ?? 'INTERNAL_ERROR');
}
