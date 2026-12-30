-- Legacy seed migration. The `posts` table is now also created idempotently by
-- the core schema at boot (`CORE_SCHEMA`), so this file exists only for
-- pre-existing deployments that set up their database via `wrangler d1
-- migrations apply` before the runtime schema system was introduced. It is
-- kept idempotent so it never conflicts with a table already created at boot.
CREATE TABLE IF NOT EXISTS posts (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'published',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
