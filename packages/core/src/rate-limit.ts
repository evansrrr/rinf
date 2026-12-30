import type { D1DatabaseLike } from "./db";

/**
 * Sliding-window rate limiting for user-generated writes.
 *
 * The auth plugin has its own limiters because it protects different things (mail
 * cost, password guessing). This one protects the content surface: with anonymous
 * posting enabled, nothing else stops a script from filling the feed.
 *
 * Thresholds are constants rather than settings on purpose — they are generous
 * for a school forum, and a per-deployment knob would need its own admin UI for
 * little benefit.
 */
export const WRITE_LIMITS = {
  "post.create": { max: 5, windowMs: 10 * 60 * 1000 },
  "comment.create": { max: 20, windowMs: 10 * 60 * 1000 },
  "analytics.record": { max: 60, windowMs: 10 * 60 * 1000 },
  // Full-history search reads every published row; bound how often a client
  // can request that unindexed scan.
  "search.all": { max: 30, windowMs: 10 * 60 * 1000 },
} as const;

export type WriteScope = keyof typeof WRITE_LIMITS;

export interface WriteLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/** Counts a write by scope + subject inside the window, then records it. */
export async function consumeWriteBudget(
  db: D1DatabaseLike,
  scope: WriteScope,
  subject: string,
  now: number = Date.now()
): Promise<WriteLimitResult> {
  const { max, windowMs } = WRITE_LIMITS[scope];

  const row = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM rate_limit_events WHERE scope = ? AND subject = ? AND created_at > ?"
    )
    .bind(scope, subject, now - windowMs)
    .first<{ n: number }>();

  if ((row?.n ?? 0) >= max) {
    return { allowed: false, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }

  // Count-then-insert is intentionally not atomic: two simultaneous requests may
  // both pass at the boundary, which is fine for slowing spam down. Making it
  // strict would need a transaction for no practical gain here. Opportunistic
  // cleanup keeps the event table (especially high-volume analytics) from
  // growing without bound: rows older than this scope's window can never
  // affect a future decision.
  const statements = [
    db
      .prepare("DELETE FROM rate_limit_events WHERE scope = ? AND created_at <= ?")
      .bind(scope, now - windowMs),
    db
      .prepare("INSERT INTO rate_limit_events (id, scope, subject, created_at) VALUES (?, ?, ?, ?)")
      .bind(crypto.randomUUID(), scope, subject, now),
  ];
  if (db.batch) {
    await db.batch(statements);
  } else {
    for (const statement of statements) await statement.run();
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Whose budget this is: the account when signed in, otherwise the client IP.
 * Anonymous traffic is exactly what this limiter exists for, so it must still
 * have a stable subject.
 */
export function writeLimitSubject(userId: string | null, ip: string): string {
  return userId ? `user:${userId}` : `ip:${ip}`;
}
