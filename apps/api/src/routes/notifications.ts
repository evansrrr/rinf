import { createRoute } from "@hono/zod-openapi";
import { PostRepository } from "@rinf/core";
import {
  notificationListQuerySchema,
  notificationListResponseSchema,
  okResponseSchema,
} from "@rinf/contracts";
import { requireUser } from "../guards";
import { apiPath, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import { serializeNotification } from "../serializers";
import {
  listNotifications,
  markAllNotificationsRead,
  unreadNotificationCount,
  usersById,
} from "../services";

const listRoute = createRoute({
  method: "get",
  path: apiPath("/notifications"),
  tags: ["Notifications"],
  summary: "List the viewer's notifications",
  description:
    "In-app notifications for the signed-in user, newest first, paginated, with the total unread count. `post` is null when the post is deleted or not public; `actor` is null for system moderation notices.",
  request: { query: notificationListQuerySchema },
  responses: {
    200: jsonResponse("Paginated notifications and unread count.", notificationListResponseSchema),
    ...standardErrors(),
  },
});

const markReadRoute = createRoute({
  method: "put",
  path: apiPath("/notifications/read"),
  tags: ["Notifications"],
  summary: "Mark all notifications as read",
  description: "Idempotently marks every unread notification of the signed-in user as read.",
  responses: {
    200: jsonResponse("All notifications marked read.", okResponseSchema),
    ...standardErrors(),
  },
});

export function registerNotificationRoutes(api: ApiApp): void {
  api.openapi(listRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const { page, pageSize } = c.req.valid("query");
    const rows = await listNotifications(db, user.id, pageSize + 1, (page - 1) * pageSize);
    const hasMore = rows.length > pageSize;
    const notifications = hasMore ? rows.slice(0, pageSize) : rows;

    const actorIds = [
      ...new Set(
        notifications
          .map((notification) => notification.actor_id)
          .filter((id): id is string => Boolean(id))
      ),
    ];
    const postIds = [
      ...new Set(
        notifications
          .map((notification) => notification.post_id)
          .filter((id): id is string => Boolean(id))
      ),
    ];
    const [actors, posts, unreadCount] = await Promise.all([
      usersById(db, actorIds),
      new PostRepository(db).listByIds(postIds, Math.max(postIds.length, 1)),
      unreadNotificationCount(db, user.id),
    ]);
    const postById = new Map(posts.map((post) => [post.id, post]));
    const origin = c.get("publicOrigin");

    return c.json(
      {
        items: notifications.map((notification) => {
          const actor = notification.actor_id
            ? actors.get(notification.actor_id) ?? null
            : null;
          const post = notification.post_id ? postById.get(notification.post_id) : undefined;
          return serializeNotification(
            notification,
            actor,
            post ? { id: post.id, title: post.title } : null,
            origin
          );
        }),
        pagination: { page, pageSize, hasMore },
        unreadCount,
      },
      200
    );
  });

  api.openapi(markReadRoute, async (c) => {
    const user = requireUser(c);
    await markAllNotificationsRead(c.get("db"), user.id);
    return c.json({ ok: true as const }, 200);
  });
}
