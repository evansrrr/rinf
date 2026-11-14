/**
 * Schema owned by the auth plugin. Applied idempotently by the core
 * `applySchema` helper. `author_id` on `posts` is nullable so anonymous posts
 * from before auth was installed are preserved.
 */
export const AUTH_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  username        TEXT NOT NULL,
  display_name    TEXT,
  bio             TEXT,
  avatar_url      TEXT,
  email           TEXT,
  password_hash   TEXT,
  is_super_admin  INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users (username COLLATE NOCASE);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_id    TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions (token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id, expires_at);
CREATE TABLE IF NOT EXISTS verification_codes (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  code_hash  TEXT NOT NULL,
  purpose    TEXT NOT NULL DEFAULT 'login',
  attempts   INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
ALTER TABLE verification_codes ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_verification_codes_email ON verification_codes (email, purpose);
CREATE TABLE IF NOT EXISTS verification_rate_limits (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  ip         TEXT,
  purpose    TEXT NOT NULL DEFAULT 'login',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vrl_email ON verification_rate_limits (email, created_at);
CREATE INDEX IF NOT EXISTS idx_vrl_ip ON verification_rate_limits (ip, created_at);
CREATE TABLE IF NOT EXISTS login_attempts (
  id         TEXT PRIMARY KEY,
  username   TEXT NOT NULL,
  ip         TEXT,
  success    INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_username ON login_attempts (username, created_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts (ip, created_at);
-- author_id is added here (not in CORE_SCHEMA) so the auth-less build never
-- references the column; its index therefore has to live here too. Order
-- matters: the ALTER below runs before this CREATE INDEX at boot.
ALTER TABLE posts ADD COLUMN author_id TEXT REFERENCES users(id);
ALTER TABLE users ADD COLUMN is_super_admin INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts (author_id, created_at DESC);
`;
