/**
 * Notifications are owned by this plugin and reference a recipient user, so the
 * plugin is registered only alongside `auth`. `actor_id` is nullable to allow
 * for future system notifications, but the current interaction triggers always
 * carry an actor.
 */
export const NOTIFICATIONS_SCHEMA = `
CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  actor_id   TEXT,
  type       TEXT NOT NULL,
  post_id    TEXT,
  comment_id TEXT,
  read       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications (user_id, read);
`;
