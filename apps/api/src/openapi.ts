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

const HTTP_METHODS = new Set([
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
]);
const MUTATING_METHODS = new Set(["post", "put", "patch", "delete"]);

/**
 * Operations that work without a session. Everything else requires
 * `sessionCookie`; mutating operations additionally require the double-submit
 * CSRF header, including public ones (login, registration, analytics, etc.).
 */
const PUBLIC_OPERATIONS = new Set([
  "get /api/v1/site",
  "get /api/v1/auth/csrf",
  "get /api/v1/auth/session",
  "post /api/v1/auth/register",
  "post /api/v1/auth/login",
  "post /api/v1/auth/logout",
  "post /api/v1/auth/verification/request",
  "post /api/v1/auth/email/login",
  "post /api/v1/auth/password/reset",
  "get /api/v1/auth/oauth/{provider}/start",
  "get /api/v1/auth/oauth/{provider}/callback",
  "get /api/v1/users/{username}",
  "get /api/v1/users/{username}/posts",
  "get /api/v1/posts",
  "post /api/v1/posts",
  "get /api/v1/posts/{id}",
  "get /api/v1/posts/{id}/comments",
  "post /api/v1/posts/{id}/comments",
  "get /api/v1/search",
  "post /api/v1/analytics/views",
]);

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

  for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
    if (!pathItem) continue;
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!HTTP_METHODS.has(method) || !operation || typeof operation !== "object") continue;
      const mutating = MUTATING_METHODS.has(method);
      const isPublic = PUBLIC_OPERATIONS.has(`${method} ${path}`);
      let security: Array<Record<string, string[]>>;
      if (isPublic) {
        security = mutating ? [{ csrfToken: [] }] : [];
      } else {
        security = mutating
          ? [{ sessionCookie: [], csrfToken: [] }]
          : [{ sessionCookie: [] }];
      }
      (operation as { security?: unknown }).security = security;
    }
  }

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
  };
}
