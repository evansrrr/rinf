/**
 * CSRF protection via the double-submit cookie pattern.
 *
 * A cryptographically random token is stored in an HttpOnly cookie (issued by
 * the root layout loader) and mirrored into every mutating form as a hidden
 * `csrf` field. On the server, `requireCsrf` compares the cookie value against
 * the submitted field; they only match for same-origin requests, so a
 * cross-site POST (which cannot read or set our cookie) is rejected with 403.
 *
 * The token is HttpOnly (not readable by script) because forms are rendered
 * server-side — the token reaches the page through the root loader payload,
 * not through client-side cookie reads — which keeps it safe from XSS too.
 */
export const CSRF_COOKIE = "rinf_csrf";

/** A 128-bit random token (two concatenated UUIDs, hex only). */
export function generateCsrfToken(): string {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
}

/** Reads the CSRF token from the request's cookies, or null if absent. */
export function readCsrfToken(request: Request): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === CSRF_COOKIE) return rest.join("=") || null;
  }
  return null;
}

/** Builds the Set-Cookie value for the CSRF token. */
export function csrfCookie(token: string, secure: boolean): string {
  const parts = [
    `${CSRF_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=31536000",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/** True when the submitted form field matches the cookie token. */
export function verifyCsrf(request: Request, formData: FormData): boolean {
  const cookieToken = readCsrfToken(request);
  const bodyToken = String(formData.get("csrf") ?? "");
  return Boolean(cookieToken && bodyToken && cookieToken === bodyToken);
}

/**
 * Reads the request body and verifies the CSRF token, returning the parsed
 * FormData. Throws 403 when the token is missing or mismatched. Use this in
 * place of `await request.formData()` in every mutating action.
 */
export async function requireCsrf(request: Request): Promise<FormData> {
  const formData = await request.formData();
  if (!verifyCsrf(request, formData)) {
    throw new Response("Invalid or missing CSRF token", { status: 403 });
  }
  return formData;
}
