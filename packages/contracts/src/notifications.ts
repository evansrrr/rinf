import { z } from "@hono/zod-openapi";
import { isoDateTimeSchema, paginationSchema, paginationQuerySchema, userSummarySchema } from "./common";

export const notificationTypeSchema = z
  .enum([
    "comment",
    "reply",
    "like",
    "subscription",
    "post_approved",
    "post_rejected",
    "post_removed",
    "appeal_approved",
    "appeal_rejected",
  ])
  .openapi("NotificationType");

export const notificationSchema = z
  .object({
    id: z.string(),
    type: notificationTypeSchema,
    read: z.boolean(),
    createdAt: isoDateTimeSchema,
    actor: userSummarySchema.nullable().openapi({
      description: "User who triggered the notification; null for system moderation notices.",
    }),
    postId: z.string().nullable(),
    post: z
      .object({ id: z.string(), title: z.string() })
      .nullable()
      .openapi({
        description: "Published post summary when available; null if the post was deleted or is not public.",
      }),
    commentId: z.string().nullable(),
  })
  .openapi("Notification");

export const notificationListQuerySchema = z.object({
  page: paginationQuerySchema.shape.page,
  pageSize: paginationQuerySchema.shape.pageSize,
});

export const notificationListResponseSchema = z
  .object({
    items: z.array(notificationSchema),
    pagination: paginationSchema,
    unreadCount: z.number().int().min(0).openapi({
      description: "Total unread notifications for the viewer (independent of pagination).",
    }),
  })
  .openapi("NotificationListResponse");
