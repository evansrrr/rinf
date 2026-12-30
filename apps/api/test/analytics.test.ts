import { afterEach, describe, expect, it } from "vitest";
import { utcDay } from "@rinf/plugin-analytics";
import { createSqliteD1, createTestEnv, jsonOf, login, registerUser, TestClient } from "./helpers";

const ADMIN_ENV = {
  RINF_ADMIN_USERNAME: "admin",
  RINF_ADMIN_PASSWORD: "admin-password-123",
};

describe("analytics API", () => {
  let db: ReturnType<typeof createSqliteD1>;
  afterEach(() => db?.close());

  it("gates recording behind the admin toggle and reports page/post view rollups", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const anon = new TestClient(env);
    const admin = new TestClient(env);
    await login(admin, ADMIN_ENV.RINF_ADMIN_USERNAME, ADMIN_ENV.RINF_ADMIN_PASSWORD);
    const alice = new TestClient(env);
    await registerUser(alice, "alice");

    const siteOff = await jsonOf(await anon.request("GET", "/api/v1/site"));
    expect(siteOff.capabilities.analytics).toEqual({ enabled: false });

    const disabled = await anon.request("POST", "/api/v1/analytics/views", {
      json: { metric: "page_view" },
    });
    expect(disabled.status).toBe(403);
    expect((await jsonOf(disabled)).error.code).toBe("feature_disabled");

    const initialSettings = await jsonOf(await admin.request("GET", "/api/v1/admin/settings"));
    expect(initialSettings.analytics).toEqual({ enabled: false });

    const enabled = await admin.request("PATCH", "/api/v1/admin/settings", {
      json: { analytics: { enabled: true } },
    });
    expect(enabled.status).toBe(200);
    expect((await jsonOf(enabled)).analytics).toEqual({ enabled: true });

    const siteOn = await jsonOf(await anon.request("GET", "/api/v1/site"));
    expect(siteOn.capabilities.analytics).toEqual({ enabled: true });

    const created = await alice.request("POST", "/api/v1/posts", {
      json: { title: "Viewed post", content: "Body" },
    });
    expect(created.status).toBe(201);
    const post = await jsonOf(created);

    const pageView = await anon.request("POST", "/api/v1/analytics/views", {
      json: { metric: "page_view" },
    });
    expect(pageView.status).toBe(200);
    expect(await jsonOf(pageView)).toEqual({ ok: true });

    for (let i = 0; i < 2; i += 1) {
      const postView = await anon.request("POST", "/api/v1/analytics/views", {
        json: { metric: "post_view", postId: post.id },
      });
      expect(postView.status).toBe(200);
    }

    const pageWithPostId = await anon.request("POST", "/api/v1/analytics/views", {
      json: { metric: "page_view", postId: post.id },
    });
    expect(pageWithPostId.status).toBe(400);
    expect((await jsonOf(pageWithPostId)).error.code).toBe("validation_failed");

    const missingPostId = await anon.request("POST", "/api/v1/analytics/views", {
      json: { metric: "post_view" },
    });
    expect(missingPostId.status).toBe(400);

    const unknownPost = await anon.request("POST", "/api/v1/analytics/views", {
      json: { metric: "post_view", postId: "missing" },
    });
    expect(unknownPost.status).toBe(404);

    const invalidMetric = await anon.request("POST", "/api/v1/analytics/views", {
      json: { metric: "click" },
    });
    expect(invalidMetric.status).toBe(400);
    expect((await jsonOf(invalidMetric)).error.code).toBe("validation_failed");

    expect((await alice.request("GET", "/api/v1/admin/analytics")).status).toBe(403);

    const summaryResponse = await admin.request("GET", "/api/v1/admin/analytics?days=7");
    expect(summaryResponse.status).toBe(200);
    const summary = await jsonOf(summaryResponse);
    const today = utcDay();
    expect(summary.range.days).toBe(7);
    expect(summary.range.to).toBe(today);
    expect(summary.range.from <= today).toBe(true);
    expect(summary.daily).toHaveLength(7);
    expect(summary.daily).toContainEqual({
      day: expect.any(String),
      pageViews: 1,
      postViews: 2,
    });
    expect(summary.totals).toEqual({ pageViews: 1, postViews: 2 });
    expect(summary.topPosts).toEqual([
      { postId: post.id, title: "Viewed post", views: 2 },
    ]);

    const invalidDays = await admin.request("GET", "/api/v1/admin/analytics?days=0");
    expect(invalidDays.status).toBe(400);
    expect((await jsonOf(invalidDays)).error.code).toBe("validation_failed");
  });

  it("does not consume the recording budget for rejected requests", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const admin = new TestClient(env);
    await login(admin, ADMIN_ENV.RINF_ADMIN_USERNAME, ADMIN_ENV.RINF_ADMIN_PASSWORD);
    await admin.request("PATCH", "/api/v1/admin/settings", {
      json: { analytics: { enabled: true } },
    });
    const anon = new TestClient(env);

    for (let i = 0; i < 70; i += 1) {
      const invalid = await anon.request("POST", "/api/v1/analytics/views", {
        json: { metric: "post_view", postId: "missing" },
      });
      expect(invalid.status).toBe(404);
    }
    const malformed = await anon.request("POST", "/api/v1/analytics/views", {
      json: { metric: "page_view", postId: "unexpected" },
    });
    expect(malformed.status).toBe(400);

    const valid = await anon.request("POST", "/api/v1/analytics/views", {
      json: { metric: "page_view" },
    });
    expect(valid.status).toBe(200);
  });

  it("rate limits recording per client", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const admin = new TestClient(env);
    await login(admin, ADMIN_ENV.RINF_ADMIN_USERNAME, ADMIN_ENV.RINF_ADMIN_PASSWORD);
    const enabled = await admin.request("PATCH", "/api/v1/admin/settings", {
      json: { analytics: { enabled: true } },
    });
    expect(enabled.status).toBe(200);

    const now = Date.now();
    const insert = db.raw.prepare(
      "INSERT INTO rate_limit_events (id, scope, subject, created_at) VALUES (?, 'analytics.record', 'ip:local', ?)"
    );
    for (let i = 0; i < 60; i += 1) {
      insert.run(`evt-${i}`, now);
    }

    const limited = await new TestClient(env).request("POST", "/api/v1/analytics/views", {
      json: { metric: "page_view" },
    });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
    const body = await jsonOf(limited);
    expect(body.error.code).toBe("rate_limited");
    expect(body.error.details.retryAfterSeconds).toBeGreaterThan(0);
  });
});
