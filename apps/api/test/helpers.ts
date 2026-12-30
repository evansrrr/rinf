import { DatabaseSync } from "node:sqlite";
import type { D1DatabaseLike, D1PreparedStatementLike, D1Result } from "@rinf/core";
import { app } from "../src/app";
import type { Env } from "../src/env";

export const API_ORIGIN = "http://localhost";
export const FRONTEND_ORIGIN = "https://frontend.test";

export interface SqliteD1 extends D1DatabaseLike {
  raw: DatabaseSync;
  close(): void;
}

function sqlValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

function plainRow<T>(row: unknown): T | null {
  if (row === undefined || row === null) return null;
  return { ...(row as Record<string, unknown>) } as T;
}

/**
 * In-memory D1 stand-in backed by Node's built-in SQLite. The real schema SQL
 * runs unchanged, so repositories and routes are exercised against the same
 * SQL semantics as production D1.
 */
export function createSqliteD1(): SqliteD1 {
  const db = new DatabaseSync(":memory:");

  const makeStatement = (sql: string, params: unknown[] = []): D1PreparedStatementLike => {
    const bound = params.map(sqlValue);
    return {
      bind: (...values: unknown[]) => makeStatement(sql, values),
      async all<T>(): Promise<D1Result<T>> {
        const rows = db.prepare(sql).all(...(bound as never[]));
        return { results: rows.map((row) => plainRow<T>(row) as T) };
      },
      async first<T>(): Promise<T | null> {
        const row = db.prepare(sql).get(...(bound as never[]));
        return plainRow<T>(row);
      },
      async run(): Promise<{ meta: { changes: number } }> {
        const result = db.prepare(sql).run(...(bound as never[]));
        return { meta: { changes: Number(result.changes) } };
      },
    };
  };

  return {
    raw: db,
    prepare: (query: string) => makeStatement(query),
    async batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const statement of statements) {
        await statement.run();
        results.push({ results: [] });
      }
      return results;
    },
    close: () => db.close(),
  };
}

export function createTestEnv(db: SqliteD1, overrides: Partial<Env> = {}): Env {
  return {
    DB: db as unknown as D1Database,
    RINF_ALLOWED_ORIGINS: FRONTEND_ORIGIN,
    ...overrides,
  };
}

export interface RequestOptions {
  json?: unknown;
  body?: BodyInit;
  headers?: HeadersInit;
  origin?: string | null;
  csrf?: boolean;
  cookies?: boolean;
}

/** A tiny browser-like client: keeps cookies and echoes the CSRF token. */
export class TestClient {
  readonly cookies = new Map<string, string>();
  csrfToken: string | null = null;

  constructor(
    readonly env: Env,
    readonly origin: string = API_ORIGIN
  ) {}

  async request(method: string, path: string, options: RequestOptions = {}): Promise<Response> {
    const upper = method.toUpperCase();
    const headers = new Headers(options.headers);
    const mutating = ["POST", "PUT", "PATCH", "DELETE"].includes(upper);

    if (mutating && options.csrf !== false) {
      if (!this.csrfToken) await this.fetchCsrf();
      headers.set("X-CSRF-Token", this.csrfToken ?? "");
    }

    if (options.origin !== null) {
      const originHeader = options.origin ?? this.origin;
      if (mutating || options.origin !== undefined) {
        headers.set("Origin", originHeader);
      }
    }

    if (options.cookies !== false && this.cookies.size > 0) {
      headers.set(
        "Cookie",
        [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join("; ")
      );
    }

    let body: BodyInit | undefined = options.body;
    if (options.json !== undefined) {
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(options.json);
    }

    const response = await app.request(
      this.origin + path,
      { method: upper, headers, body },
      this.env
    );
    this.storeCookies(response);
    return response;
  }

  private async fetchCsrf(): Promise<void> {
    const response = await this.request("GET", "/api/v1/auth/csrf");
    if (!response.ok) throw new Error(`CSRF bootstrap failed: ${response.status}`);
    const body = (await response.json()) as { csrfToken: string };
    this.csrfToken = body.csrfToken;
  }

  private storeCookies(response: Response): void {
    const setCookies = response.headers.getSetCookie();
    for (const header of setCookies) {
      const [pair, ...attributes] = header.split(";");
      const index = pair.indexOf("=");
      if (index < 0) continue;
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      const expired = attributes.some(
        (attribute) => attribute.trim().toLowerCase() === "max-age=0"
      );
      if (expired || !value) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
}

// Tests assert against arbitrary JSON fields; callers can narrow with a generic
// when a response shape matters more than a quick assertion.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function jsonOf<T = any>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

/** Writes a settings row directly, after the first API request has booted the schema. */
export function setDbSetting(db: SqliteD1, key: string, value: string): void {
  db.raw
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
    .run(key, value);
}

export async function registerUser(
  client: TestClient,
  username: string,
  password = "password123",
  extra: Record<string, unknown> = {}
) {
  const response = await client.request("POST", "/api/v1/auth/register", {
    json: { username, password, ...extra },
  });
  if (response.status !== 201) {
    throw new Error(`register ${username} failed: ${response.status} ${await response.text()}`);
  }
  const body = await jsonOf<{ viewer: { user: { id: string; username: string } } }>(response);
  return body.viewer.user;
}

export async function login(client: TestClient, username: string, password: string) {
  const response = await client.request("POST", "/api/v1/auth/login", {
    json: { username, password },
  });
  if (response.status !== 200) {
    throw new Error(`login ${username} failed: ${response.status} ${await response.text()}`);
  }
  return jsonOf<{
    viewer: {
      user: { id: string; username: string };
      permissions: string[];
      isSuperAdmin: boolean;
      canModerate: boolean;
    };
  }>(response);
}
