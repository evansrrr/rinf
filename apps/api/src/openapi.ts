import { OpenAPIHono } from "@hono/zod-openapi";
import type { z } from "@hono/zod-openapi";
import { apiErrorSchema } from "@rinf/contracts";
import type { AppEnv } from "./env";

/** Every JSON endpoint lives under this prefix. */
export const API_PREFIX = "/api/v1";

export type ApiApp = OpenAPIHono<AppEnv>;

/** `{ description, content: { "application/json": { schema } } }` response object. */
export function jsonResponse(description: string, schema: z.ZodType) {
  return {
    description,
    content: { "application/json": { schema } },
  };
}

export function errorJson(description: string) {
  return jsonResponse(description, apiErrorSchema);
}

/** Shared error responses. Every handler returns the same `{ error: ... }` envelope. */
export function standardErrors() {
  return {
    400: errorJson("Invalid request (see error.details for validation issues)."),
    401: errorJson("Authentication required."),
    403: errorJson("Forbidden, origin/CSRF rejected, or feature disabled."),
    404: errorJson("Resource not found."),
    409: errorJson("Conflict (e.g. a name or email is already taken)."),
    429: errorJson("Rate limited (see the Retry-After header)."),
  };
}

/**
 * Path helper: route files declare paths relative to the API prefix and every
 * operation ends up in the OpenAPI document with its full `/api/v1/...` path.
 */
export function apiPath(path: string): string {
  return path === "/" ? API_PREFIX : `${API_PREFIX}${path}`;
}

/** Builds the full OpenAPI 3.1 document from the registered routes. */
export function buildOpenApiDocument(app: ApiApp) {
  const document = app.getOpenAPIDocument({
    openapi: "3.1.0",
    info: {
      title: "rinf API",
      version: "1.0.0",
      description:
        "JSON API for a rinf community deployment. All endpoints live under /api/v1, use camelCase fields, ISO 8601 UTC timestamps, and return errors as `{ error: { code, message, details? } }`. Mutating requests require an allowed Origin and the CSRF token from `GET /api/v1/auth/csrf` in the `X-CSRF-Token` header.",
    },
  });

  return {
    ...document,
    components: {
      ...document.components,
      securitySchemes: {
        sessionCookie: {
          type: "apiKey" as const,
          in: "cookie" as const,
          name: "rinf_session",
          description:
            "HttpOnly session cookie set by login/register/email/OAuth. Send requests with credentials included.",
        },
        csrfToken: {
          type: "apiKey" as const,
          in: "header" as const,
          name: "X-CSRF-Token",
          description:
            "Double-submit CSRF token from GET /api/v1/auth/csrf. Required on every POST/PUT/PATCH/DELETE together with the rinf_csrf cookie and an allowed Origin/Referer.",
        },
      },
    },
    security: [{ sessionCookie: [] }],
  };
}
