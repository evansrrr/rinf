import { describe, expect, it } from "vitest";
import type { D1DatabaseLike, D1PreparedStatementLike } from "./db";
import { consumeWriteBudget, WRITE_LIMITS, writeLimitSubject } from "./rate-limit";

/** Minimal store that answers the two statements the limiter issues. */
function makeDb() {
  const events: Array<{ scope: string; subject: string; createdAt: number }> = [];

  const db: D1DatabaseLike = {
    prepare(query: string): D1PreparedStatementLike {
      let params: unknown[] = [];
      const statement: D1PreparedStatementLike = {
        bind(...values: unknown[]) {
          params = values;
          return statement;
        },
        async all() {
          return { results: [] };
        },
        async first<T>(): Promise<T | null> {
          const [scope, subject, since] = params as [string, string, number];
          const count = events.filter(
            (event) =>
              event.scope === scope && event.subject === subject && event.createdAt > since
          ).length;
          return { n: count } as T;
        },
        async run() {
          if (query.startsWith("INSERT INTO rate_limit_events")) {
            const [, scope, subject, createdAt] = params as [string, string, string, number];
            events.push({ scope, subject, createdAt });
          }
          return {};
        },
      };
      return statement;
    },
  };

  return { db, events };
}

describe("writeLimitSubject", () => {
  it("keys signed-in writes by account and anonymous ones by IP", () => {
    expect(writeLimitSubject("u1", "1.2.3.4")).toBe("user:u1");
    expect(writeLimitSubject(null, "1.2.3.4")).toBe("ip:1.2.3.4");
  });
});

describe("consumeWriteBudget", () => {
  const limit = WRITE_LIMITS["post.create"].max;

  it("allows writes up to the limit, then refuses with a retry hint", async () => {
    const { db } = makeDb();
    const now = 1_000_000;

    for (let i = 0; i < limit; i++) {
      const result = await consumeWriteBudget(db, "post.create", "user:u1", now);
      expect(result.allowed).toBe(true);
    }

    const blocked = await consumeWriteBudget(db, "post.create", "user:u1", now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(WRITE_LIMITS["post.create"].windowMs / 1000);
  });

  it("does not count writes that fell out of the window", async () => {
    const { db } = makeDb();
    const start = 1_000_000;
    const window = WRITE_LIMITS["post.create"].windowMs;

    for (let i = 0; i < limit; i++) {
      await consumeWriteBudget(db, "post.create", "user:u1", start);
    }
    expect((await consumeWriteBudget(db, "post.create", "user:u1", start)).allowed).toBe(false);

    // One window later every earlier event is outside the lookback.
    const later = start + window + 1;
    expect((await consumeWriteBudget(db, "post.create", "user:u1", later)).allowed).toBe(true);
  });

  it("keeps scopes and subjects in separate budgets", async () => {
    const { db } = makeDb();
    const now = 1_000_000;

    for (let i = 0; i < limit; i++) {
      await consumeWriteBudget(db, "post.create", "user:u1", now);
    }

    expect((await consumeWriteBudget(db, "post.create", "user:u1", now)).allowed).toBe(false);
    // Same user, different surface.
    expect((await consumeWriteBudget(db, "comment.create", "user:u1", now)).allowed).toBe(true);
    // Same surface, different user.
    expect((await consumeWriteBudget(db, "post.create", "user:u2", now)).allowed).toBe(true);
  });

  it("records a write only when it is allowed", async () => {
    const { db, events } = makeDb();
    const now = 1_000_000;

    for (let i = 0; i < limit; i++) {
      await consumeWriteBudget(db, "post.create", "user:u1", now);
    }
    await consumeWriteBudget(db, "post.create", "user:u1", now);

    expect(events).toHaveLength(limit);
  });
});
