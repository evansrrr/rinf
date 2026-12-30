import { describe, expect, it } from "vitest";
import type {
  D1DatabaseLike,
  D1PreparedStatementLike,
  D1Result,
  SettingsStore,
} from "@rinf/core";
import { AnalyticsRepository, dayRange, utcDay } from "./repository";
import { DEFAULT_ANALYTICS_SETTINGS, getAnalyticsSettings } from "./settings";

class FakeSettingsStore implements SettingsStore {
  constructor(private values: Record<string, string> = {}) {}
  async get(key: string): Promise<string | null> {
    return this.values[key] ?? null;
  }
  async set(key: string, value: string): Promise<void> {
    this.values[key] = value;
  }
  async delete(key: string): Promise<void> {
    delete this.values[key];
  }
}

interface FakeResponse {
  results: unknown[];
}

class FakeStatement implements D1PreparedStatementLike {
  values: unknown[] = [];
  constructor(
    private db: FakeDb,
    readonly query: string
  ) {}
  // Access to the owning fake's responder is part of the test harness contract.
  bind(...values: unknown[]): D1PreparedStatementLike {
    this.values = values;
    return this;
  }
  async all<T>(): Promise<D1Result<T>> {
    const match = this.db.responder(this.query, this.values);
    return { results: (match?.results ?? []) as T[] };
  }
  async first<T>(): Promise<T | null> {
    return null;
  }
  async run(): Promise<unknown> {
    this.db.runs.push({ query: this.query, values: this.values });
    return {};
  }
}

class FakeDb implements D1DatabaseLike {
  runs: Array<{ query: string; values: unknown[] }> = [];
  constructor(
    readonly responder: (query: string, values: unknown[]) => FakeResponse | null = () => null
  ) {}
  prepare(query: string): D1PreparedStatementLike {
    return new FakeStatement(this, query);
  }
}

describe("analytics day helpers", () => {
  it("formats UTC days and lists inclusive windows oldest first", () => {
    const now = Date.UTC(2026, 0, 10, 23, 30);
    expect(utcDay(now)).toBe("2026-01-10");
    expect(dayRange(3, now)).toEqual(["2026-01-08", "2026-01-09", "2026-01-10"]);
    expect(dayRange(1, now)).toEqual(["2026-01-10"]);
  });
});

describe("analytics settings", () => {
  it("defaults to disabled and reads the stored toggle", async () => {
    expect(DEFAULT_ANALYTICS_SETTINGS.enabled).toBe(false);
    expect((await getAnalyticsSettings(new FakeSettingsStore())).enabled).toBe(false);
    expect(
      (await getAnalyticsSettings(new FakeSettingsStore({ "analytics.enabled": "true" }))).enabled
    ).toBe(true);
    expect(
      (await getAnalyticsSettings(new FakeSettingsStore({ "analytics.enabled": "false" }))).enabled
    ).toBe(false);
  });
});

describe("AnalyticsRepository", () => {
  it("upserts daily counters with an empty post id for site metrics", async () => {
    const db = new FakeDb();
    const repo = new AnalyticsRepository(db);
    const at = Date.UTC(2026, 0, 10, 12);

    await repo.recordView("page_view", null, at);

    expect(db.runs).toHaveLength(1);
    expect(db.runs[0].query).toContain("ON CONFLICT(day, metric, post_id) DO UPDATE");
    expect(db.runs[0].values).toEqual(["2026-01-10", "page_view", ""]);
  });

  it("builds a zero-filled summary from aggregated totals", async () => {
    const now = Date.UTC(2026, 0, 10, 12);
    const calls: Array<{ query: string; values: unknown[] }> = [];
    const db = new FakeDb((query, values) => {
      calls.push({ query, values });
      if (query.includes("WHERE day >= ? AND day <= ?") && query.includes("GROUP BY metric")) {
        return {
          results: [
            { metric: "page_view", total: 5 },
            { metric: "post_view", total: 3 },
          ],
        };
      }
      if (query.includes("GROUP BY day, metric")) {
        return {
          results: [
            { day: "2026-01-09", metric: "page_view", total: 2 },
            { day: "2026-01-10", metric: "post_view", total: 3 },
          ],
        };
      }
      if (query.includes("GROUP BY post_id")) {
        return { results: [{ post_id: "p1", views: 3 }] };
      }
      return null;
    });
    const repo = new AnalyticsRepository(db);

    const summary = await repo.summary(3, now);

    expect(summary.range).toEqual({ from: "2026-01-08", to: "2026-01-10", days: 3 });
    expect(calls.filter((call) => call.query.includes("day <= ?")).map((call) => call.values)).toEqual([
      ["2026-01-08", "2026-01-10"],
      ["2026-01-08", "2026-01-10"],
      ["2026-01-08", "2026-01-10", 10],
    ]);
    expect(summary.totals).toEqual({ pageViews: 5, postViews: 3 });
    expect(summary.daily).toEqual([
      { day: "2026-01-08", pageViews: 0, postViews: 0 },
      { day: "2026-01-09", pageViews: 2, postViews: 0 },
      { day: "2026-01-10", pageViews: 0, postViews: 3 },
    ]);
    expect(summary.topPosts).toEqual([{ postId: "p1", views: 3 }]);
  });
});
