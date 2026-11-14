/**
 * A minimal structural subset of Cloudflare's D1 database API.
 *
 * Core depends on this interface (not on the concrete D1 types) so that it
 * stays framework-agnostic and can be unit-tested with an in-memory fake.
 * The real `D1Database` exposed by Workers satisfies this interface.
 */
export interface D1Result<T> {
  results: T[];
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all<T = unknown>(): Promise<D1Result<T>>;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  /**
   * Runs several statements in a single round trip (D1's `batch`). Optional so
   * that the lightweight fakes used in unit tests can omit it; callers must
   * fall back to sequential execution when it is absent.
   */
  batch?<T = unknown>(statements: D1PreparedStatementLike[]): Promise<D1Result<T>[]>;
}
