import { z } from "@hono/zod-openapi";

export const analyticsMetricSchema = z
  .enum(["page_view", "post_view"])
  .openapi("AnalyticsMetric", {
    description:
      "Event kind to count. page_view is a site-wide view; post_view is a view of a single published post and requires postId.",
    example: "page_view",
  });

export const recordAnalyticsViewRequestSchema = z
  .object({
    metric: analyticsMetricSchema,
    postId: z
      .string()
      .min(1)
      .optional()
      .openapi({
        description:
          "Published post id. Required when metric is `post_view`; must be omitted for `page_view`.",
        example: "00000000-0000-0000-0000-000000000000",
      }),
  })
  .superRefine((value, ctx) => {
    if (value.metric === "page_view" && value.postId !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["postId"],
        message: "postId must be omitted for page_view.",
      });
    }
    if (value.metric === "post_view" && !value.postId) {
      ctx.addIssue({
        code: "custom",
        path: ["postId"],
        message: "postId is required for post_view.",
      });
    }
  })
  .openapi("RecordAnalyticsViewRequest");

export const adminAnalyticsQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .min(1)
    .max(365)
    .default(30)
    .openapi({ description: "Number of UTC days to include, ending today (1-365).", example: 30 }),
});

export const adminAnalyticsDailyPointSchema = z
  .object({
    day: z.string().openapi({ description: "UTC calendar day (`YYYY-MM-DD`).", example: "2026-01-01" }),
    pageViews: z.number().int().min(0),
    postViews: z.number().int().min(0),
  })
  .openapi("AdminAnalyticsDailyPoint");

export const adminAnalyticsTopPostSchema = z
  .object({
    postId: z.string(),
    title: z.string().nullable().openapi({
      description: "Current post title, or null if the post is no longer published or was deleted.",
    }),
    views: z.number().int().min(0),
  })
  .openapi("AdminAnalyticsTopPost");

export const adminAnalyticsResponseSchema = z
  .object({
    range: z.object({
      from: z.string().openapi({ description: "First UTC day in the window (`YYYY-MM-DD`)." }),
      to: z.string().openapi({ description: "Last UTC day in the window, today (`YYYY-MM-DD`)." }),
      days: z.number().int().min(1),
    }),
    totals: z.object({ pageViews: z.number().int().min(0), postViews: z.number().int().min(0) }),
    daily: z
      .array(adminAnalyticsDailyPointSchema)
      .openapi({ description: "One entry per day in the range, oldest first, zero-filled." }),
    topPosts: z
      .array(adminAnalyticsTopPostSchema)
      .openapi({ description: "Up to ten most viewed posts in the range, highest first." }),
  })
  .openapi("AdminAnalyticsResponse");
