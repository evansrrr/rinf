import { describe, expect, it } from "vitest";
import type { D1DatabaseLike, D1PreparedStatementLike, D1Result } from "./db";
import { PostRepository, escapeLike } from "./posts";

class FakeStatement implements D1PreparedStatementLike {
  values: unknown[] = [];
  bind(...values: unknown[]): D1PreparedStatementLike {
    this.values = values;
    return this;
  }
  async all<T>(): Promise<D1Result<T>> {
    return { results: [] };
  }
  async first<T>(): Promise<T | null> {
    return null;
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

describe("PostRepository", () => {
  it("creates a post with a generated id and default published status", async () => {
    const db = new FakeDb();
    const repo = new PostRepository(db);

    const post = await repo.create({ title: "Hello", content: "World" });

    expect(post.id).toBeTruthy();
    expect(post.status).toBe("published");
    expect(post.created_at).toBeGreaterThan(0);
    expect(db.statement.values).toEqual([
      post.id,
      "Hello",
      "World",
      "published",
      post.created_at,
      post.updated_at,
    ]);
  });
});

describe("escapeLike", () => {
  it("escapes LIKE wildcards so they match literally", () => {
    expect(escapeLike("100% done")).toBe("100\\% done");
    expect(escapeLike("a_b")).toBe("a\\_b");
    expect(escapeLike("back\\slash")).toBe("back\\\\slash");
    expect(escapeLike("plain text")).toBe("plain text");
  });
});

describe("PostRepository.search", () => {
  it("binds escaped patterns for title and content", async () => {
    const db = new FakeDb();
    const repo = new PostRepository(db);

    await repo.search("100% done");

    expect(db.statement.values).toEqual(["%100\\% done%", "%100\\% done%", 50, 0]);
  });
});
