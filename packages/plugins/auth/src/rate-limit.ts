import type { D1DatabaseLike } from "@rinf/core";

/**
 * Verification-code request rate limiting. Two independent dimensions are
 * enforced on a sliding window:
 *
 * - per email: prevents bombarding a single mailbox (and the mail provider).
 * - per IP: prevents a single client from spraying many different addresses.
 *
 * Limits are intentionally conservative because sending mail is the most
 * expensive (and abuse-prone) operation the account system performs.
 */
export const RATE_LIMITS = {
  emailMinute: { windowMs: 60 * 1000, max: 1 },
  emailDay: { windowMs: 24 * 60 * 60 * 1000, max: 5 },
  ipMinute: { windowMs: 60 * 1000, max: 5 },
  ipHour: { windowMs: 60 * 60 * 1000, max: 20 },
} as const;

export interface RateLimitResult {
  ok: boolean;
  retryAfterSeconds?: number;
  reason?: string;
}

export interface RateLimitCounts {
  emailMinute: number;
  emailDay: number;
  ipMinute: number;
  ipHour: number;
}

/** Pure decision function so limits can be unit-tested without a database. */
export function evaluateRateLimit(counts: RateLimitCounts): RateLimitResult {
  if (counts.emailMinute >= RATE_LIMITS.emailMinute.max) {
    return {
      ok: false,
      retryAfterSeconds: 60,
      reason: "Please wait a minute before requesting another code.",
    };
  }
  if (counts.emailDay >= RATE_LIMITS.emailDay.max) {
    return {
      ok: false,
      retryAfterSeconds: 24 * 60 * 60,
      reason: "Too many codes have been requested for this email today.",
    };
  }
  if (counts.ipMinute >= RATE_LIMITS.ipMinute.max) {
    return {
      ok: false,
      retryAfterSeconds: 60,
      reason: "Too many requests. Please wait a minute and try again.",
    };
  }
  if (counts.ipHour >= RATE_LIMITS.ipHour.max) {
    return {
      ok: false,
      retryAfterSeconds: 60 * 60,
      reason: "Too many requests. Please try again later.",
    };
  }
  return { ok: true };
}

async function count(
  db: D1DatabaseLike,
  whereClause: string,
  ...params: unknown[]
): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS c FROM verification_rate_limits WHERE ${whereClause}`)
    .bind(...params)
    .first<{ c: number }>();
  return row?.c ?? 0;
}

export async function checkVerificationRateLimit(
  db: D1DatabaseLike,
  email: string,
  ip: string
): Promise<RateLimitResult> {
  const now = Date.now();
  const [emailMinute, emailDay, ipMinute, ipHour] = await Promise.all([
    count(db, "email = ? AND created_at > ?", email, now - RATE_LIMITS.emailMinute.windowMs),
    count(db, "email = ? AND created_at > ?", email, now - RATE_LIMITS.emailDay.windowMs),
    count(db, "ip = ? AND created_at > ?", ip, now - RATE_LIMITS.ipMinute.windowMs),
    count(db, "ip = ? AND created_at > ?", ip, now - RATE_LIMITS.ipHour.windowMs),
  ]);

  return evaluateRateLimit({ emailMinute, emailDay, ipMinute, ipHour });
}

/** Records a request so subsequent requests are counted against the limit. */
export async function recordVerificationRequest(
  db: D1DatabaseLike,
  email: string,
  ip: string,
  purpose: string
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO verification_rate_limits (id, email, ip, purpose, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .bind(crypto.randomUUID(), email, ip, purpose, Date.now())
    .run();
}

/** Best-effort extraction of the client IP across Workers and local dev. */
export function clientIp(request: Request): string {
  return (
    request.headers.get("CF-Connecting-IP") ??
    request.headers.get("cf-connecting-ip") ??
    "local"
  );
}
