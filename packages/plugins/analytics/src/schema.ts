/**
 * Analytics stores pre-aggregated daily counters instead of raw event rows.
 * Each day + metric + post is a single row whose `count` is incremented in
 * place, so storage stays proportional to days × posts instead of traffic.
 *
 * `post_id` is `''` for site-wide metrics (e.g. page_view) so the composite
 * primary key works with plain NOT NULL columns.
 */
export const ANALYTICS_SCHEMA = `
CREATE TABLE IF NOT EXISTS analytics_daily (
  day     TEXT NOT NULL,
  metric  TEXT NOT NULL,
  post_id TEXT NOT NULL DEFAULT '',
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, metric, post_id)
);
CREATE INDEX IF NOT EXISTS idx_analytics_daily_metric_day ON analytics_daily (metric, day);
CREATE INDEX IF NOT EXISTS idx_analytics_daily_post_day ON analytics_daily (post_id, day);
`;
