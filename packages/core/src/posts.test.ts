import { describe, expect, it } from "vitest";
import type { D1DatabaseLike, D1PreparedStatementLike, D1Result } from "./db";
import { PostRepository, SEARCH_WINDOW_DAYS, escapeLike } from "./posts";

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
  /** Last prepared SQL, so tests can assert the shape of the query. */
  query = "";
  prepare(query: string): D1PreparedStatementLike {
    this.query = query;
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
  const DAY = 24 * 60 * 60 * 1000;

  it("bounds the scan to the search window by default", async () => {
    const db = new FakeDb();

    await new PostRepository(db).search("100% done");

    const [since, titlePattern, contentPattern, orderPattern, limit, offset] =
      db.statement.values as [number, string, string, string, number, number];

    // ~365 days back: cheap assertions on the boundary rather than an exact clock.
    expect(since).toBeGreaterThan(Date.now() - (SEARCH_WINDOW_DAYS + 1) * DAY);
    expect(since).toBeLessThan(Date.now() - (SEARCH_WINDOW_DAYS - 1) * DAY);

    expect(titlePattern).toBe("%100\\% done%");
    expect(contentPattern).toBe("%100\\% done%");
    expect(orderPattern).toBe("%100\\% done%");
    expect(limit).toBe(50);
    expect(offset).toBe(0);
  });

  it("scans everything when allTime is requested", async () => {
    const db = new FakeDb();

    await new PostRepository(db).search("physics", { allTime: true });

    expect((db.statement.values as unknown[])[0]).toBe(0);
  });

  it("filters by status and orders title hits first", async () => {
    const db = new FakeDb();

    await new PostRepository(db).search("physics");

    expect(db.query).toContain("status = 'published'");
    expect(db.query).toContain("created_at >= ?");
    expect(db.query).toContain("ORDER BY (title LIKE ?");
  });

  it("returns an excerpt rather than full bodies", async () => {
    const db = new FakeDb();

    await new PostRepository(db).search("physics");

    expect(db.query).toContain("substr(content, 1, 400)");
    expect(db.query).not.toContain("SELECT *");
  });

  it("passes limit and offset through", async () => {
    const db = new FakeDb();

    await new PostRepository(db).search("physics", { limit: 21, offset: 40 });

    const values = db.statement.values as unknown[];
    expect(values.slice(-2)).toEqual([21, 40]);
  });
});
