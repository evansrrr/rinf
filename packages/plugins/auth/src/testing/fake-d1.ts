import type { D1DatabaseLike, D1PreparedStatementLike, D1Result } from "@rinf/core";

export interface FakeQuery {
  /** Whitespace-normalised SQL, so assertions do not depend on formatting. */
  query: string;
  params: unknown[];
}

/** Returns the rows/row for a statement, or undefined for "no match". */
export type FakeHandler = (input: FakeQuery) => unknown;

export function normalizeQuery(query: string): string {
  return query.replace(/\s+/g, " ").trim();
}

export interface FakeDb extends D1DatabaseLike {
  /** Every statement executed through `run`, in order. */
  queries: FakeQuery[];
  /** Each `batch` call as the list of statements it contained. */
  batches: FakeQuery[][];
}

/**
 * A minimal in-memory D1 stand-in for unit tests.
 *
 * The handler receives the normalised SQL plus bound parameters and returns the
 * rows (for `all`), a single row (for `first`), or nothing (for `run`). Supports
 * `batch` so code paths that coalesce statements can be tested too.
 */
export function createFakeDb(handler: FakeHandler): FakeDb {
  const queries: FakeQuery[] = [];
  const batches: FakeQuery[][] = [];

  const makeStatement = (rawQuery: string, params: unknown[] = []): D1PreparedStatementLike => ({
    bind: (...values: unknown[]) => makeStatement(rawQuery, values),

    async all<T>(): Promise<D1Result<T>> {
      const rows = handler({ query: normalizeQuery(rawQuery), params });
      return { results: (Array.isArray(rows) ? rows : []) as T[] };
    },

    async first<T>(): Promise<T | null> {
      const row = handler({ query: normalizeQuery(rawQuery), params });
      const value = Array.isArray(row) ? row[0] : row;
      return (value ?? null) as T | null;
    },

    async run(): Promise<unknown> {
      const input = { query: normalizeQuery(rawQuery), params };
      queries.push(input);
      handler(input);
      return {};
    },
  });

  return {
    queries,
    batches,
    prepare: (query: string) => makeStatement(query),
    async batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<D1Result<T>[]> {
      const start = queries.length;
      for (const statement of statements) {
        await statement.run();
      }
      batches.push(queries.slice(start));
      return statements.map(() => ({ results: [] }) as D1Result<T>);
    },
  };
}
