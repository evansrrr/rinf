import type { D1DatabaseLike } from "@rinf/core";

/**
 * Password-login rate limiting (brute-force protection). Failed attempts are
 * recorded in `login_attempts` and counted on a sliding window, independently
 * per username and per IP. A successful login does not reset other usernames'
 * counters, but a given username/IP is only blocked while its recent failures
 * exceed the tunable threshold.
 */
export interface LoginRateLimitConfig {
  maxAttempts: number;
  windowMinutes: number;
}

export interface LoginRateLimitResult {
  ok: boolean;
  retryAfterSeconds?: number;
  reason?: string;
}

function windowMs(config: LoginRateLimitConfig): number {
  return config.windowMinutes * 60 * 1000;
}

async function failures(
  db: D1DatabaseLike,
  whereClause: string,
  since: number,
  ...params: unknown[]
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS c FROM login_attempts WHERE ${whereClause} AND success = 0 AND created_at > ?`
    )
    .bind(...params, since)
    .first<{ c: number }>();
  return row?.c ?? 0;
}

export async function checkLoginRateLimit(
  db: D1DatabaseLike,
  username: string,
  ip: string,
  config: LoginRateLimitConfig
): Promise<LoginRateLimitResult> {
  const since = Date.now() - windowMs(config);

  const [byUsername, byIp] = await Promise.all([
    failures(db, "username = ?", since, username),
    failures(db, "ip = ?", since, ip),
  ]);

  if (byUsername >= config.maxAttempts) {
    return {
      ok: false,
      retryAfterSeconds: config.windowMinutes * 60,
      reason: "Too many failed login attempts for this account. Please try again later.",
    };
  }
  // An IP may attempt many different usernames, so allow a higher ceiling.
  if (byIp >= config.maxAttempts * 3) {
    return {
      ok: false,
      retryAfterSeconds: config.windowMinutes * 60,
      reason: "Too many login attempts from this network. Please try again later.",
    };
  }

  return { ok: true };
}

export async function recordLoginAttempt(
  db: D1DatabaseLike,
  username: string,
  ip: string,
  success: boolean
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO login_attempts (id, username, ip, success, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .bind(crypto.randomUUID(), username, ip, success ? 1 : 0, Date.now())
    .run();
}
