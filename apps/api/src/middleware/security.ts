import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../env";
import { ApiError } from "../errors";
import { CSRF_COOKIE, readCookie, timingSafeEqual } from "../lib/cookies";
import { isOriginAllowed, originOfUrl } from "../lib/origins";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ALLOWED_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
const ALLOWED_HEADERS = "Content-Type, X-CSRF-Token, Accept";

/**
 * Request security for every API route:
 *
 * 1. Exact-origin CORS (`RINF_ALLOWED_ORIGINS` + the request's own origin),
 *    always with `Access-Control-Allow-Credentials: true`; there is no wildcard.
 * 2. On state-changing methods, an Origin/Referer check (same-origin or
 *    allowlisted) plus double-submit CSRF validation: the HttpOnly `rinf_csrf`
 *    cookie must equal the `X-CSRF-Token` header.
 *
 * Browser fetch/forms send `Origin` on cross-origin and same-origin POST/PUT/
 * DELETE automatically, so compliant frontends do not need extra work beyond
 * echoing the token returned by `GET /api/v1/auth/csrf`.
 */
export const securityMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const request = c.req.raw;
  const method = request.method.toUpperCase();
  const requestOrigin = new URL(request.url).origin;
  const originHeader = request.headers.get("Origin");

  if (originHeader !== null) {
    const originAllowed =
      originOfUrl(originHeader) !== null &&
      isOriginAllowed(originHeader, requestOrigin, c.env);
    if (!originAllowed) {
      throw new ApiError(403, "origin_not_allowed", "This origin is not allowed to access the API.");
    }
    c.header("Access-Control-Allow-Origin", originHeader);
    c.header("Vary", "Origin");
    c.header("Access-Control-Allow-Credentials", "true");
    c.header("Access-Control-Expose-Headers", "Retry-After");
  }

  if (method === "OPTIONS") {
    c.header("Access-Control-Allow-Methods", ALLOWED_METHODS);
    c.header("Access-Control-Allow-Headers", ALLOWED_HEADERS);
    c.header("Access-Control-Max-Age", "600");
    return c.body(null, 204);
  }

  if (MUTATING_METHODS.has(method)) {
    // Origin (or, when absent, Referer) must belong to this API or an allowed frontend.
    let sourceOrigin: string | null = null;
    if (originHeader !== null) {
      sourceOrigin = originHeader;
    } else {
      const referer = request.headers.get("Referer");
      sourceOrigin = referer ? originOfUrl(referer) : null;
    }
    if (!sourceOrigin || !isOriginAllowed(sourceOrigin, requestOrigin, c.env)) {
      throw new ApiError(
        403,
        "origin_not_allowed",
        "State-changing requests require an allowed Origin or Referer header."
      );
    }

    const cookieToken = readCookie(request, CSRF_COOKIE);
    const headerToken = request.headers.get("X-CSRF-Token") ?? "";
    if (!cookieToken || !headerToken || !timingSafeEqual(cookieToken, headerToken)) {
      throw new ApiError(
        403,
        "csrf_failed",
        "Missing or invalid CSRF token. Fetch GET /api/v1/auth/csrf and send the token in X-CSRF-Token."
      );
    }
  }

  await next();
};
