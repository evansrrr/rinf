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
