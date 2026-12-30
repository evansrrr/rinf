import { describe, expect, it } from "vitest";
import type { D1DatabaseLike, D1PreparedStatementLike, D1Result } from "@rinf/core";
import { NotificationRepository } from "./repository";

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

describe("NotificationRepository", () => {
  it("creates an unread notification with a generated id", async () => {
    const db = new FakeDb();
    const repo = new NotificationRepository(db);

    await repo.create({
      userId: "u1",
      actorId: "u2",
      type: "like",
      postId: "p1",
      commentId: null,
    });

    expect(db.statement.values).toEqual([
      expect.any(String),
      "u1",
      "u2",
      "like",
      "p1",
      null,
      expect.any(Number),
    ]);
  });

  it("nulls optional actor/post/comment ids", async () => {
    const db = new FakeDb();
    const repo = new NotificationRepository(db);

    await repo.create({ userId: "u1", type: "comment" });

    expect(db.statement.values).toEqual([
      expect.any(String),
      "u1",
      null,
      "comment",
      null,
      null,
      expect.any(Number),
    ]);
  });

  it("binds user id, limit, and offset when listing", async () => {
    const db = new FakeDb();
    const repo = new NotificationRepository(db);

    await repo.listByUser("u1", 30, 60);

    expect(db.statement.values).toEqual(["u1", 30, 60]);
  });

  it("defaults the listing offset to zero", async () => {
    const db = new FakeDb();
    const repo = new NotificationRepository(db);

    await repo.listByUser("u1", 30);

    expect(db.statement.values).toEqual(["u1", 30, 0]);
  });

  it("binds user id for the unread count", async () => {
    const db = new FakeDb();
    const repo = new NotificationRepository(db);

    await repo.countUnread("u1");

    expect(db.statement.values).toEqual(["u1"]);
  });

  it("binds user id when marking all read", async () => {
    const db = new FakeDb();
    const repo = new NotificationRepository(db);

    await repo.markAllRead("u1");

    expect(db.statement.values).toEqual(["u1"]);
  });
});
