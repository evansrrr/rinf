import type { D1DatabaseLike } from "@rinf/core";
import type {
  AnalyticsDailyPoint,
  AnalyticsMetric,
  AnalyticsMetricTotals,
  AnalyticsSummary,
  AnalyticsTopPost,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
const TOP_POST_LIMIT = 10;

/** UTC calendar day (`YYYY-MM-DD`) for the given timestamp. */
export function utcDay(at: number = Date.now()): string {
  return new Date(at).toISOString().slice(0, 10);
}

/**
 * Days covered by a `days`-long window ending today (UTC), oldest first. The
 * window is inclusive of today, so `days = 1` yields just today.
 */
export function dayRange(days: number, now: number = Date.now()): string[] {
  const result: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    result.push(utcDay(now - offset * DAY_MS));
  }
  return result;
}

/**
 * Data access for daily analytics aggregates. Writes are single-statement
 * upserts (`ON CONFLICT ... DO UPDATE`) so concurrent increments cannot lose
 * counts the way a read-modify-write would.
 */
export class AnalyticsRepository {
  constructor(private db: D1DatabaseLike) {}

  async recordView(
    metric: AnalyticsMetric,
    postId: string | null = null,
    now: number = Date.now()
  ): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO analytics_daily (day, metric, post_id, count)
         VALUES (?, ?, ?, 1)
         ON CONFLICT(day, metric, post_id) DO UPDATE SET count = count + 1`
      )
      .bind(utcDay(now), metric, postId ?? "")
      .run();
  }

  async totals(sinceDay: string, untilDay: string): Promise<AnalyticsMetricTotals> {
    const rows = await this.db
      .prepare(
        `SELECT metric, SUM(count) AS total
         FROM analytics_daily
         WHERE day >= ? AND day <= ?
         GROUP BY metric`
      )
      .bind(sinceDay, untilDay)
      .all<{ metric: string; total: number }>();
    const totals: AnalyticsMetricTotals = { pageViews: 0, postViews: 0 };
    for (const row of rows.results) {
      if (row.metric === "page_view") totals.pageViews = row.total;
      else if (row.metric === "post_view") totals.postViews = row.total;
    }
    return totals;
  }

  async dailyTotals(
    sinceDay: string,
    untilDay: string
  ): Promise<Array<{ day: string; metric: string; total: number }>> {
    const rows = await this.db
      .prepare(
        `SELECT day, metric, SUM(count) AS total
         FROM analytics_daily
         WHERE day >= ? AND day <= ?
         GROUP BY day, metric
         ORDER BY day ASC`
      )
      .bind(sinceDay, untilDay)
      .all<{ day: string; metric: string; total: number }>();
    return rows.results;
  }

  async topPosts(
    sinceDay: string,
    untilDay: string,
    limit: number = TOP_POST_LIMIT
  ): Promise<AnalyticsTopPost[]> {
    const rows = await this.db
      .prepare(
        `SELECT post_id, SUM(count) AS views
         FROM analytics_daily
         WHERE metric = 'post_view' AND post_id <> '' AND day >= ? AND day <= ?
         GROUP BY post_id
         ORDER BY views DESC, post_id ASC
         LIMIT ?`
      )
      .bind(sinceDay, untilDay, limit)
      .all<{ post_id: string; views: number }>();
    return rows.results.map((row) => ({ postId: row.post_id, views: row.views }));
  }

  /** Full admin summary for the last `days` UTC days, including zero-view days. */
  async summary(days: number, now: number = Date.now()): Promise<AnalyticsSummary> {
    const rangeDays = dayRange(days, now);
    const from = rangeDays[0] ?? utcDay(now);
    const to = rangeDays[rangeDays.length - 1] ?? utcDay(now);

    const [totals, dailyRows, topPosts] = await Promise.all([
      this.totals(from, to),
      this.dailyTotals(from, to),
      this.topPosts(from, to),
    ]);

    const byDay = new Map<string, AnalyticsDailyPoint>();
    for (const day of rangeDays) {
      byDay.set(day, { day, pageViews: 0, postViews: 0 });
    }
    for (const row of dailyRows) {
      const point = byDay.get(row.day);
      if (!point) continue;
      if (row.metric === "page_view") point.pageViews = row.total;
      else if (row.metric === "post_view") point.postViews = row.total;
    }

    return {
      range: { from, to, days },
      totals,
      daily: rangeDays.map((day) => byDay.get(day)!),
      topPosts,
    };
  }
}
