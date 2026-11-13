import { describe, expect, it } from "vitest";
import type { D1DatabaseLike, D1PreparedStatementLike, D1Result } from "@rinf/core";
import { EngagementRepository } from "./repository";

class FakeStatement implements D1PreparedStatementLike {
  values: unknown[] = [];
  firstResult: unknown = null;
  bind(...values: unknown[]): D1PreparedStatementLike {
    this.values = values;
    return this;
  }
  async all<T>(): Promise<D1Result<T>> {
    return { results: [] };
  }
  async first<T>(): Promise<T | null> {
    return this.firstResult as T | null;
  }
  async run(): Promise<unknown> {
    return {};
  }
}

class FakeDb implements D1DatabaseLike {
  statement = new FakeStatement();
  prepare(_query: string): D1PreparedStatementLike {
    return this.statement;
  }
}

describe("EngagementRepository", () => {
  it("returns an empty like-count map for no post ids", async () => {
    const repo = new EngagementRepository(new FakeDb());
    expect(await repo.likeCounts([])).toEqual(new Map());
  });

  it("returns an empty liked set for no post ids", async () => {
    const repo = new EngagementRepository(new FakeDb());
    expect(await repo.likedPostIds("u1", [])).toEqual(new Set());
  });

  it("binds user id then post ids when resolving liked state", async () => {
    const db = new FakeDb();
    const repo = new EngagementRepository(db);
    await repo.likedPostIds("u1", ["p1", "p2"]);
    expect(db.statement.values).toEqual(["u1", "p1", "p2"]);
  });

  it("inserts a like and returns true when absent", async () => {
    const db = new FakeDb();
    db.statement.firstResult = null;
    const repo = new EngagementRepository(db);

    const active = await repo.toggleLike("p1", "u1");

    expect(active).toBe(true);
    expect(db.statement.values).toEqual(["p1", "u1", expect.any(Number)]);
  });

  it("deletes a like and returns false when present", async () => {
    const db = new FakeDb();
    db.statement.firstResult = { x: 1 };
    const repo = new EngagementRepository(db);

    const active = await repo.toggleBookmark("p1", "u1");

    expect(active).toBe(false);
    expect(db.statement.values).toEqual(["p1", "u1"]);
  });

  it("toggles a subscription through the same idempotent path", async () => {
    const db = new FakeDb();
    db.statement.firstResult = null;
    const repo = new EngagementRepository(db);

    const active = await repo.toggleSubscription("p1", "u1");

    expect(active).toBe(true);
    expect(db.statement.values).toEqual(["p1", "u1", expect.any(Number)]);
  });
});
