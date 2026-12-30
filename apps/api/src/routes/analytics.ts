import { createRoute } from "@hono/zod-openapi";
import { consumeWriteBudget, PostRepository, writeLimitSubject } from "@rinf/core";
import { okResponseSchema, recordAnalyticsViewRequestSchema } from "@rinf/contracts";
import { AnalyticsRepository } from "@rinf/plugin-analytics";
import { clientIp } from "@rinf/plugin-auth";
import { featureDisabled, invalidField, notFound, rateLimited } from "../errors";
import { apiPath, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import { analyticsSettings } from "../services";

const recordViewRoute = createRoute({
  method: "post",
  path: apiPath("/analytics/views"),
  tags: ["Analytics"],
  summary: "Record a page or post view",
  description:
    "Public. Increments a daily rollup counter: `page_view` is site-wide (omit `postId`), `post_view` targets a single published post (`postId` required). Returns 403 `feature_disabled` unless analytics is enabled, 404 for a missing or unpublished post, and 429 when the per-user/IP recording budget is exhausted. Uses the standard CSRF/Origin requirements for mutating endpoints.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: recordAnalyticsViewRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("View recorded.", okResponseSchema),
    ...standardErrors(),
  },
});

export function registerAnalyticsRoutes(api: ApiApp): void {
  api.openapi(recordViewRoute, async (c) => {
    const db = c.get("db");
    const settings = await analyticsSettings(db);
    if (!settings.enabled) throw featureDisabled("Analytics is disabled for this deployment.");

    const body = c.req.valid("json");
    const repo = new AnalyticsRepository(db);
    let targetPostId: string | undefined;
    if (body.metric === "page_view") {
      if (body.postId !== undefined) {
        throw invalidField("postId", "postId must be omitted for page_view.");
      }
    } else {
      if (!body.postId) throw invalidField("postId", "postId is required for post_view.");
      const post = await new PostRepository(db).get(body.postId);
      if (!post || post.status !== "published") throw notFound("Post not found.");
      targetPostId = post.id;
    }

    const limit = await consumeWriteBudget(
      db,
      "analytics.record",
      writeLimitSubject(c.get("user")?.id ?? null, clientIp(c.req.raw))
    );
    if (!limit.allowed) {
      throw rateLimited(limit.retryAfterSeconds, "Too many analytics events. Please slow down.");
    }
    if (targetPostId) {
      await repo.recordView("post_view", targetPostId);
    } else {
      await repo.recordView("page_view");
    }
    return c.json({ ok: true as const }, 200);
  });
}
