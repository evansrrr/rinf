/**
 * Schema owned by the oauth plugin. `oauth_accounts` links a local user to an
 * external identity; `oauth_states` holds one-time CSRF state for in-flight
 * authorization requests. The `users` table is owned by the auth plugin.
 */
export const OAUTH_SCHEMA = `
CREATE TABLE IF NOT EXISTS oauth_accounts (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  provider    TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (provider, provider_id)
);
CREATE INDEX IF NOT EXISTS idx_oauth_accounts_user ON oauth_accounts (user_id);
CREATE TABLE IF NOT EXISTS oauth_states (
  id          TEXT PRIMARY KEY,
  state_hash  TEXT NOT NULL,
  redirect_to TEXT,
  expires_at  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_oauth_states_hash ON oauth_states (state_hash);
`;
