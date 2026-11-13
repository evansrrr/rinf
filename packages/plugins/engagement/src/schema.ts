/**
 * Engagement owns three user↔post relation tables. Each uses a composite
 * primary key so a user can only like/bookmark/subscribe a given post once,
 * which makes toggling a single idempotent upsert/delete.
 *
 * Engagement depends on the `auth` plugin (it is only registered alongside it),
 * so `user_id` always references a real user row.
 */
export const ENGAGEMENT_SCHEMA = `
CREATE TABLE IF NOT EXISTS post_likes (
  post_id    TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_post_likes_post ON post_likes (post_id);

CREATE TABLE IF NOT EXISTS post_bookmarks (
  post_id    TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_post_bookmarks_user ON post_bookmarks (user_id, created_at);

CREATE TABLE IF NOT EXISTS post_subscriptions (
  post_id    TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_post_subscriptions_user ON post_subscriptions (user_id, created_at);
`;
