import { OpenAPIHono } from "@hono/zod-openapi";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";
import { API_PREFIX, buildOpenApiDocument, type ApiApp } from "./openapi";
import type { AppEnv } from "./env";
import { ApiError, errorResponse } from "./errors";
import { isOriginAllowed } from "./lib/origins";
import { contextMiddleware } from "./middleware/context";
import { securityMiddleware } from "./middleware/security";
import { registerAccountRoutes } from "./routes/account";
import { registerAdminRoutes } from "./routes/admin";
import { registerAnalyticsRoutes } from "./routes/analytics";
import { registerAuthRoutes } from "./routes/auth";
import { registerCommentRoutes } from "./routes/comments";
import { registerEngagementRoutes } from "./routes/engagement";
import { registerModerationRoutes } from "./routes/moderation";
import { registerNotificationRoutes } from "./routes/notifications";
import { registerPostRoutes } from "./routes/posts";
import { registerSearchRoutes } from "./routes/search";
import { registerSiteRoutes } from "./routes/site";
import { registerUserRoutes } from "./routes/users";

/** Attaches CORS headers to an error response when the request's Origin is allowed. */
function withCors(c: Context<AppEnv>, response: Response): Response {
  const origin = c.req.header("Origin");
  if (!origin) return response;
  let requestOrigin: string;
  try {
    requestOrigin = new URL(c.req.url).origin;
  } catch {
    return response;
  }
  if (!isOriginAllowed(origin, requestOrigin, c.env)) return response;
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Vary", "Origin");
  headers.set("Access-Control-Expose-Headers", "Retry-After");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function validationDetails(error: z.ZodError, target: string) {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.map(String).join(".") : target,
    message: issue.message,
    code: issue.code,
  }));
}

/** Compiles a Hono route pattern (`/posts/:id`) into a whole-path matcher. */
function pathMatcher(pattern: string): RegExp {
  const source = pattern
    .split("/")
    .map((segment) => {
      if (segment.startsWith(":") && segment.length > 1) return "[^/]+";
      if (segment === "*") return ".*";
      return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  return new RegExp(`^${source}$`);
}

/** Maps registered path patterns to the methods that serve them (for 405s). */
function buildMethodTable(routes: ReadonlyArray<{ method: string; path: string }>) {
  const byPattern = new Map<string, { matcher: RegExp; methods: Set<string> }>();
  for (const route of routes) {
    if (route.method === "ALL") continue;
    let entry = byPattern.get(route.path);
    if (!entry) {
      entry = { matcher: pathMatcher(route.path), methods: new Set() };
      byPattern.set(route.path, entry);
    }
    entry.methods.add(route.method.toUpperCase());
  }
  return [...byPattern.values()];
}

export function createApp(): ApiApp {
  const api: ApiApp = new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            error: {
              code: "validation_failed" as const,
              message: "Request validation failed.",
              details: validationDetails(result.error, result.target),
            },
          },
          400
        );
      }
    },
  });

  api.use("*", securityMiddleware);
  api.use("*", contextMiddleware);

  registerSiteRoutes(api);
  registerAuthRoutes(api);
  registerAccountRoutes(api);
  registerUserRoutes(api);
  registerPostRoutes(api);
  registerCommentRoutes(api);
  registerEngagementRoutes(api);
  registerSearchRoutes(api);
  registerNotificationRoutes(api);
  registerModerationRoutes(api);
  registerAnalyticsRoutes(api);
  registerAdminRoutes(api);

  // Served from the assembled route table without touching the database.
  api.get(`${API_PREFIX}/openapi.json`, (c) => {
    c.header("Cache-Control", "public, max-age=300");
    return c.json(buildOpenApiDocument(api));
  });

  const methodTable = buildMethodTable(api.routes);

  api.notFound((c) => {
    for (const entry of methodTable) {
      if (!entry.matcher.test(c.req.path)) continue;
      const allow = [...entry.methods].sort().join(", ");
      return withCors(
        c,
        errorResponse(
          405,
          "method_not_allowed",
          `${c.req.method} is not supported for ${c.req.path}.`,
          undefined,
          { Allow: allow }
        )
      );
    }
    return withCors(
      c,
      errorResponse(404, "not_found", `No API route matches ${c.req.method} ${c.req.path}.`)
    );
  });

  api.onError((err, c) => {
    if (err instanceof ApiError) {
      return withCors(
        c,
        errorResponse(err.status, err.code, err.message, err.details, err.headers)
      );
    }
    if (err instanceof HTTPException) {
      const status = err.status;
      if (status === 400) {
        return withCors(c, errorResponse(400, "bad_request", "Malformed request."));
      }
      const code =
        status === 404
          ? "not_found"
          : status === 405
            ? "method_not_allowed"
            : status === 401
              ? "unauthorized"
              : status === 403
                ? "forbidden"
                : status >= 500
                  ? "internal_error"
                  : "bad_request";
      return withCors(
        c,
        errorResponse(status as ContentfulStatusCode, code, err.message || "Request failed.")
      );
    }
    console.error("[api] unhandled error", err);
    return withCors(c, errorResponse(500, "internal_error", "An unexpected error occurred."));
  });

  return api;
}

/** Shared application instance for the Worker entry and tests. */
export const app = createApp();
