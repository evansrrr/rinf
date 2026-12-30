import { z } from "@hono/zod-openapi";
import { isoDateTimeSchema, userSummarySchema } from "./common";

export const reportTargetTypeSchema = z.enum(["post", "comment"]).openapi("ReportTargetType");
export const reportStatusSchema = z.enum(["pending", "resolved", "dismissed"]).openapi("ReportStatus");

export const createReportRequestSchema = z
  .object({
    targetType: reportTargetTypeSchema,
    targetId: z.string().min(1),
    reason: z.string().trim().min(1).max(1000).openapi({ description: "Why the content should be reviewed (trimmed, non-empty)." }),
  })
  .openapi("CreateReportRequest");

export const reportSchema = z
  .object({
    id: z.string(),
    targetType: reportTargetTypeSchema,
    targetId: z.string(),
    reporterId: z.string().nullable(),
    reason: z.string(),
    status: reportStatusSchema,
    createdAt: isoDateTimeSchema,
  })
  .openapi("Report");

export const appealTargetTypeSchema = z.enum(["post"]).openapi("AppealTargetType");
export const appealStatusSchema = z.enum(["pending", "resolved", "rejected"]).openapi("AppealStatus");

export const createAppealRequestSchema = z
  .object({
    targetType: appealTargetTypeSchema,
    targetId: z.string().min(1),
    reason: z.string().trim().min(1).max(1000).openapi({ description: "Why the removal should be reviewed (trimmed, non-empty)." }),
  })
  .openapi("CreateAppealRequest");

export const appealSchema = z
  .object({
    id: z.string(),
    targetType: appealTargetTypeSchema,
    targetId: z.string(),
    userId: z.string(),
    reason: z.string(),
    status: appealStatusSchema,
    createdAt: isoDateTimeSchema,
  })
  .openapi("Appeal");

export const moderationPostSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    content: z.string(),
    contentHtml: z.string(),
    status: z.enum(["published", "pending", "hidden"]),
    author: userSummarySchema.nullable(),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
  })
  .openapi("ModerationPost");

export const moderationPostListSchema = z
  .object({ items: z.array(moderationPostSchema) })
  .openapi("ModerationPostList");

export const moderationReportSchema = reportSchema
  .extend({
    reporter: userSummarySchema.nullable(),
    target: z.object({
      type: reportTargetTypeSchema,
      id: z.string(),
      title: z.string().openapi({ description: "Post title or a truncated comment snippet (or a fallback when deleted)." }),
      postId: z.string().nullable().openapi({ description: "Post id to open in the frontend, if known." }),
    }),
  })
  .openapi("ModerationReport");

export const moderationReportListSchema = z
  .object({ items: z.array(moderationReportSchema) })
  .openapi("ModerationReportList");

export const moderationAppealSchema = appealSchema
  .extend({
    user: userSummarySchema.nullable(),
    post: z.object({ id: z.string(), title: z.string() }).nullable(),
  })
  .openapi("ModerationAppeal");

export const moderationAppealListSchema = z
  .object({ items: z.array(moderationAppealSchema) })
  .openapi("ModerationAppealList");
