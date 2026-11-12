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
`;

/**
 * Applies a SQL schema string to D1 idempotently. Statements are split on `;`
 * and run one at a time:
 *
 * - `CREATE TABLE/INDEX IF NOT EXISTS` run as-is (idempotent).
 * - `ALTER TABLE ... ADD COLUMN` checks `PRAGMA table_info` first so a column
 *   added by a plugin is only added once (SQLite has no `ADD COLUMN IF NOT
 *   EXISTS`).
 */
export async function applySchema(db: D1DatabaseLike, sql: string): Promise<void> {
  const statements = sql
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);

  for (const statement of statements) {
    if (statement.toUpperCase().startsWith("ALTER TABLE")) {
      const match = statement.match(/ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+(\w+)/i);
      if (match) {
        const [, table, column] = match;
        const existing = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
        if (!existing.results.some((c) => c.name === column)) {
          await db.prepare(statement).run();
        }
      } else {
        await db.prepare(statement).run();
      }
    } else {
      await db.prepare(statement).run();
    }
  }
}
