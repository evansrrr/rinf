import type { Env } from "../env";

/**
 * Parses `RINF_ALLOWED_ORIGINS` into normalized origins (`scheme://host[:port]`).
 * Entries that are not valid absolute origins are ignored rather than crashing
 * the Worker; a typo simply fails closed (no origin is allowed).
 */
export function allowedOrigins(env: Env): string[] {
  const raw = env.RINF_ALLOWED_ORIGINS ?? "";
  const origins = new Set<string>();
  for (const part of raw.split(/[\s,]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const url = new URL(trimmed);
      if (url.protocol === "http:" || url.protocol === "https:") origins.add(url.origin);
    } catch {
      // Ignore malformed entries.
    }
  }
  return [...origins];
}

export function originOfUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** True when `origin` is the request's own origin or explicitly allowlisted. */
export function isOriginAllowed(origin: string, requestOrigin: string, env: Env): boolean {
  if (origin === requestOrigin) return true;
  return allowedOrigins(env).includes(origin);
}

/** Public origin used in absolute URLs: `RINF_PUBLIC_ORIGIN`, else the request origin. */
export function publicOrigin(env: Env, request: Request): string {
  const configured = env.RINF_PUBLIC_ORIGIN?.trim();
  if (configured) {
    const origin = originOfUrl(configured);
    if (origin) return origin;
  }
  return new URL(request.url).origin;
}

export function absoluteUrl(pathOrUrl: string, origin: string): string {
  try {
    const resolved = new URL(pathOrUrl, origin);
    if (resolved.protocol === "http:" || resolved.protocol === "https:") {
      return resolved.toString();
    }
  } catch {
    // Fall through to the safe same-origin fallback.
  }
  return origin;
}

/**
 * Validates an OAuth post-login destination.
 *
 * Accepted:
 * - a same-origin absolute path (`/posts/1`, `/settings?tab=email`), and
 * - an absolute http(s) URL whose origin is exactly listed in
 *   `RINF_ALLOWED_ORIGINS`.
 *
 * Everything else (protocol-relative `//evil.example`, backslash tricks,
 * `javascript:`, unlisted origins) falls back to `/`. This is the open-redirect
 * fix: the callback redirects only to values this function approved at start.
 */
export function validateReturnTo(raw: string | null | undefined, env: Env): string {
  if (!raw) return "/";
  const value = raw.trim();
  if (!value) return "/";

  if (value.startsWith("/")) {
    // Reject protocol-relative URLs and backslash variants browsers normalize
    // into `//host`.
    if (value.startsWith("//") || value.startsWith("/\\") || value.includes("\0")) return "/";
    if (/[\r\n]/.test(value)) return "/";
    return value;
  }

  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "/";
    if (!allowedOrigins(env).includes(url.origin)) return "/";
    return url.toString();
  } catch {
    return "/";
  }
}
