import { describe, expect, it } from "vitest";
import { CORE_SCHEMA, applySchema } from "./schema";

describe("CORE_SCHEMA", () => {
  it("creates the posts table so the core is self-contained", () => {
    // Regression guard: the posts table must be created by the runtime schema
    // (idempotent at boot), never only by an external migration, or a fresh
    // deploy would fail on the first insert with "no such table: posts".
    expect(CORE_SCHEMA).toMatch(/CREATE TABLE IF NOT EXISTS posts\s*\(/);
  });

  it("creates the settings table", () => {
    expect(CORE_SCHEMA).toMatch(/CREATE TABLE IF NOT EXISTS settings\s*\(/);
  });

  it("indexes the feed query (status + created_at) so listing is not a full scan", () => {
    expect(CORE_SCHEMA).toMatch(/CREATE INDEX IF NOT EXISTS idx_posts_status_created/);
  });
});

describe("applySchema", () => {
  function makeDb(columnNames: string[]) {
    const executed: string[] = [];
    const db = {
      prepare(query: string) {
        return {
          async all() {
            if (query.toUpperCase().startsWith("PRAGMA TABLE_INFO")) {
              return { results: columnNames.map((name) => ({ name })) };
            }
            return { results: [] };
          },
          async first() {
            return null;
          },
          async run() {
            executed.push(query);
            return {};
          },
          bind() {
            return this;
          },
        };
      },
    };
    return { db, executed };
  }

  it("skips an ALTER TABLE when the column already exists", async () => {
    const { db, executed } = makeDb(["author_id"]);

    await applySchema(db as never, "ALTER TABLE posts ADD COLUMN author_id TEXT;");

    expect(executed).toEqual([]);
  });

  it("runs an ALTER TABLE when the column is missing", async () => {
    const { db, executed } = makeDb([]);

    await applySchema(db as never, "ALTER TABLE posts ADD COLUMN author_id TEXT;");

    expect(executed).toEqual(["ALTER TABLE posts ADD COLUMN author_id TEXT"]);
  });
});

describe("applySchema batching", () => {
  function makeBatchDb(options: { batchThrows?: boolean } = {}) {
    const batched: string[][] = [];
    const executed: string[] = [];
    const db = {
      prepare(query: string) {
        return {
          query,
          async all() {
            return { results: [] };
          },
          async first() {
            return null;
          },
          async run() {
            executed.push(query);
            return {};
          },
          bind() {
            return this;
          },
        };
      },
      async batch(statements: Array<{ query: string }>) {
        if (options.batchThrows) throw new Error("batch does not accept DDL");
        batched.push(statements.map((statement) => statement.query));
        return [];
      },
    };
    return { db, batched, executed };
  }

  it("sends consecutive statements as one batch instead of N queries", async () => {
    const { db, batched, executed } = makeBatchDb();

    await applySchema(
      db as never,
      "CREATE TABLE a (id TEXT); CREATE TABLE b (id TEXT); CREATE INDEX i ON a (id);"
    );

    expect(batched).toEqual([
      ["CREATE TABLE a (id TEXT)", "CREATE TABLE b (id TEXT)", "CREATE INDEX i ON a (id)"],
    ]);
    expect(executed).toEqual([]);
  });

  it("keeps the ALTER before a following index on the new column", async () => {
    const { db, executed } = makeBatchDb();

    await applySchema(
      db as never,
      [
        "CREATE TABLE posts (id TEXT)",
        "ALTER TABLE posts ADD COLUMN author_id TEXT",
        "CREATE INDEX i ON posts (author_id)",
      ].join(";")
    );

    expect(executed).toEqual([
      "CREATE TABLE posts (id TEXT)",
      "ALTER TABLE posts ADD COLUMN author_id TEXT",
      "CREATE INDEX i ON posts (author_id)",
    ]);
  });

  it("falls back to sequential runs when batch rejects the statements", async () => {
    const { db, executed } = makeBatchDb({ batchThrows: true });

    await applySchema(db as never, "CREATE TABLE a (id TEXT); CREATE TABLE b (id TEXT);");

    expect(executed).toEqual(["CREATE TABLE a (id TEXT)", "CREATE TABLE b (id TEXT)"]);
  });

  it("strips -- comments so a commented ALTER is still detected", async () => {
    const { db, executed } = makeBatchDb();

    await applySchema(
      db as never,
      "-- adds the column\nALTER TABLE posts ADD COLUMN author_id TEXT;"
    );

    expect(executed).toEqual(["ALTER TABLE posts ADD COLUMN author_id TEXT"]);
  });
});
