import type { D1DatabaseLike } from "./db";

/**
 * Core-owned schema, applied idempotently at startup. The `settings` table is
 * a core service (the plugin contract hands a `SettingsStore` to every plugin),
 * and `posts` is the core forum entity — the minimal installable system is
 * posting only, so posts lives here rather than in any plugin.
 *
 * `author_id` is deliberately absent: it is owned by the `auth` plugin, which
 * adds it with an idempotent `ALTER TABLE` when installed, so the auth-less
 * (anonymous) build never references the column.
 */
export const CORE_SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS posts (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'published',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_status_created ON posts (status, created_at DESC);
CREATE TABLE IF NOT EXISTS rate_limit_events (
  id         TEXT PRIMARY KEY,
  scope      TEXT NOT NULL,
  subject    TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limit_lookup ON rate_limit_events (scope, subject, created_at);
CREATE INDEX IF NOT EXISTS idx_rate_limit_expiry ON rate_limit_events (scope, created_at);
`;

const ALTER_TABLE_PATTERN = /^ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+(\w+)/i;

/**
 * Applies a SQL schema string to D1 idempotently. Statements are split on `;`
 * and executed in order:
 *
 * - Consecutive non-`ALTER` statements are sent as one `batch`, so a schema
 *   with N statements costs one round trip instead of N. That matters on
 *   Workers, where every D1 statement counts against the per-request
 *   subrequest budget during a cold-start boot.
 * - `ALTER TABLE ... ADD COLUMN` checks `PRAGMA table_info` first so a column
 *   added by a plugin is only added once (SQLite has no `ADD COLUMN IF NOT
 *   EXISTS`). Each `ALTER` also flushes the pending batch, so ordering is
 *   preserved — an index on a column created by a preceding `ALTER` still
 *   works.
 */
export async function applySchema(db: D1DatabaseLike, sql: string): Promise<void> {
  const statements = sql
    // Strip `--` line comments first: a comment above a statement would
    // otherwise hide it from the `^ALTER TABLE` check below.
    .replace(/--[^\n]*/g, "")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);

  let pending: string[] = [];

  const flush = async (): Promise<void> => {
    if (pending.length === 0) return;
    const statements = pending;
    pending = [];
    await runBatch(db, statements);
  };

  for (const statement of statements) {
    if (ALTER_TABLE_PATTERN.test(statement)) {
      await flush();
      await applyAlterTable(db, statement);
      continue;
    }
    pending.push(statement);
  }

  await flush();
}

/** Runs a group of statements as one `batch`; falls back to sequential runs. */
async function runBatch(db: D1DatabaseLike, statements: string[]): Promise<void> {
  if (statements.length === 1 || !db.batch) {
    for (const statement of statements) {
      await db.prepare(statement).run();
    }
    return;
  }

  try {
    await db.batch(statements.map((statement) => db.prepare(statement)));
  } catch {
    // Every statement in the schema is idempotent (`IF NOT EXISTS`, guarded
    // ALTERs), so re-running them one by one is a safe degrade path for
    // implementations whose `batch` rejects DDL.
    for (const statement of statements) {
      await db.prepare(statement).run();
    }
  }
}

async function applyAlterTable(db: D1DatabaseLike, statement: string): Promise<void> {
  const match = statement.match(ALTER_TABLE_PATTERN);
  if (!match) {
    await db.prepare(statement).run();
    return;
  }

  const [, table, column] = match;
  const existing = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
  if (!existing.results.some((c) => c.name === column)) {
    await db.prepare(statement).run();
  }
}
