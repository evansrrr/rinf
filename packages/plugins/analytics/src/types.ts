/** Metrics accepted by the public recording endpoint. */
export type AnalyticsMetric = "page_view" | "post_view";

/** One aggregated row of the `analytics_daily` rollup table. */
export interface AnalyticsDailyRow {
  day: string;
  metric: string;
  post_id: string;
  count: number;
}

export interface AnalyticsMetricTotals {
  pageViews: number;
  postViews: number;
}

/** Zero-filled per-day totals for the requested window (ascending by day). */
export interface AnalyticsDailyPoint {
  day: string;
  pageViews: number;
  postViews: number;
}

export interface AnalyticsTopPost {
  postId: string;
  views: number;
}

export interface AnalyticsSummary {
  range: { from: string; to: string; days: number };
  totals: AnalyticsMetricTotals;
  daily: AnalyticsDailyPoint[];
  topPosts: AnalyticsTopPost[];
}
