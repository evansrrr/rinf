import type { Env } from "../env";

export const CSRF_COOKIE = "rinf_csrf";
export const CSRF_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/** A 256-bit random token (hex only), stored in the `rinf_csrf` cookie. */
export function generateCsrfToken(): string {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=") || null;
  }
  return null;
}

/** Constant-time string comparison for secret-ish tokens (CSRF). */
export function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  let diff = left.length ^ right.length;
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i += 1) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

type SameSite = "Lax" | "Strict" | "None";

/**
 * Cross-site deployments (`RINF_COOKIE_SAMESITE=none`) need `SameSite=None;
 * Secure`. Everything else uses `Lax` for CSRF protection. `None` always forces
 * `Secure`, as browsers reject it otherwise.
 */
export function cookiePolicy(
  request: Request,
  env: Env
): { sameSite: SameSite; secure: boolean } {
  const requested = (env.RINF_COOKIE_SAMESITE ?? "lax").trim().toLowerCase();
  const sameSite: SameSite = requested === "none" ? "None" : requested === "strict" ? "Strict" : "Lax";
  const isHttps = new URL(request.url).protocol === "https:";
  return { sameSite, secure: isHttps || sameSite === "None" };
}

function serializeCookie(
  name: string,
  value: string,
  request: Request,
  env: Env,
  maxAgeSeconds: number
): string {
  const { sameSite, secure } = cookiePolicy(request, env);
  const parts = [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    `SameSite=${sameSite}`,
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function csrfCookie(token: string, request: Request, env: Env): string {
  return serializeCookie(CSRF_COOKIE, token, request, env, CSRF_COOKIE_MAX_AGE_SECONDS);
}

export function sessionCookieValue(
  token: string,
  request: Request,
  env: Env,
  maxAgeSeconds: number = SESSION_MAX_AGE_SECONDS
): string {
  return serializeCookie("rinf_session", token, request, env, maxAgeSeconds);
}

/** Clears the session cookie (empty value, Max-Age=0). */
export function clearSessionCookie(request: Request, env: Env): string {
  return sessionCookieValue("", request, env, 0);
}
