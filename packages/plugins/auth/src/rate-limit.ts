import type { D1DatabaseLike } from "@rinf/core";

/**
 * Verification-code request rate limiting. Two independent dimensions are
 * enforced on a sliding window:
 *
 * - per email: prevents bombarding a single mailbox (and the mail provider).
 * - per IP: prevents a single client from spraying many different addresses.
 *
 * The *thresholds* (max requests per window) are tunable by the operator via
 * `SettingsStore`; the window lengths are fixed. Sending mail is the most
 * expensive (and abuse-prone) operation the account system performs.
 */
export interface VerificationRateLimitThresholds {
  emailMinuteMax: number;
  emailDayMax: number;
  ipMinuteMax: number;
  ipHourMax: number;
}

export const DEFAULT_VERIFICATION_THRESHOLDS: VerificationRateLimitThresholds = {
  emailMinuteMax: 1,
  emailDayMax: 5,
  ipMinuteMax: 5,
  ipHourMax: 20,
};

const WINDOWS = {
  emailMinute: 60 * 1000,
  emailDay: 24 * 60 * 60 * 1000,
  ipMinute: 60 * 1000,
  ipHour: 60 * 60 * 1000,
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
export function evaluateRateLimit(
  counts: RateLimitCounts,
  thresholds: VerificationRateLimitThresholds
): RateLimitResult {
  if (counts.emailMinute >= thresholds.emailMinuteMax) {
    return {
      ok: false,
      retryAfterSeconds: 60,
      reason: "Please wait a minute before requesting another code.",
    };
  }
  if (counts.emailDay >= thresholds.emailDayMax) {
    return {
      ok: false,
      retryAfterSeconds: 24 * 60 * 60,
      reason: "Too many codes have been requested for this email today.",
    };
  }
  if (counts.ipMinute >= thresholds.ipMinuteMax) {
    return {
      ok: false,
      retryAfterSeconds: 60,
      reason: "Too many requests. Please wait a minute and try again.",
    };
  }
  if (counts.ipHour >= thresholds.ipHourMax) {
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
  ip: string,
  thresholds: VerificationRateLimitThresholds
): Promise<RateLimitResult> {
  const now = Date.now();
  const [emailMinute, emailDay, ipMinute, ipHour] = await Promise.all([
    count(db, "email = ? AND created_at > ?", email, now - WINDOWS.emailMinute),
    count(db, "email = ? AND created_at > ?", email, now - WINDOWS.emailDay),
    count(db, "ip = ? AND created_at > ?", ip, now - WINDOWS.ipMinute),
    count(db, "ip = ? AND created_at > ?", ip, now - WINDOWS.ipHour),
  ]);

  return evaluateRateLimit({ emailMinute, emailDay, ipMinute, ipHour }, thresholds);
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
