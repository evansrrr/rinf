import type { ApiErrorCode } from "@rinf/contracts";

/**
 * A controlled API failure. Handlers throw this; the app-level error handler
 * turns it into the stable `{ error: { code, message, details? } }` envelope.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: unknown,
    readonly headers?: Record<string, string>
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function errorResponse(
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: unknown,
  headers?: Record<string, string>
): Response {
  const body = details === undefined ? { code, message } : { code, message, details };
  return new Response(JSON.stringify({ error: body }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers,
    },
  });
}

export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  options: { details?: unknown; headers?: Record<string, string> } = {}
): ApiError {
  return new ApiError(status, code, message, options.details, options.headers);
}

export function unauthorized(message = "Sign in required."): ApiError {
  return new ApiError(401, "unauthorized", message);
}

export function forbidden(message = "You do not have permission to do that."): ApiError {
  return new ApiError(403, "forbidden", message);
}

export function notFound(message = "Not found."): ApiError {
  return new ApiError(404, "not_found", message);
}

export function conflict(message = "The resource is no longer in a state that allows that action."): ApiError {
  return new ApiError(409, "conflict", message);
}

/** 400 with `validation_failed` and one field-level issue in `details`. */
export function invalidField(path: string, message: string): ApiError {
  return new ApiError(400, "validation_failed", "Request validation failed.", [
    { path, message },
  ]);
}

export function featureDisabled(message = "This feature is disabled for this deployment."): ApiError {
  return new ApiError(403, "feature_disabled", message);
}

/** 429 with `Retry-After` and a `retryAfterSeconds` detail. */
export function rateLimited(retryAfterSeconds: number, message: string): ApiError {
  return new ApiError(
    429,
    "rate_limited",
    message,
    { retryAfterSeconds },
    { "Retry-After": String(retryAfterSeconds) }
  );
}
