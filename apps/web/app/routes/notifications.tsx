import { Form, Link, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { useI18n } from "@rinf/i18n";
import { timeAgo } from "@rinf/ui";
import type { NotificationType } from "@rinf/plugin-notifications";
import {
  currentUser,
  listNotifications,
  markAllNotificationsRead,
  usersById,
} from "../plugins.server";
import { CsrfField } from "../components/CsrfField";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("common.notifications");
import { requireCsrf } from "../lib/csrf";

interface NotificationItem {
  id: string;
  type: NotificationType;
  read: boolean;
  createdAt: number;
  actorName: string;
  actorHref?: string;
  postTitle: string;
  postHref?: string;
}

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const notifications = await listNotifications(db, user.id);
  const actorIds = [
    ...new Set(
      notifications.map((n) => n.actor_id).filter((id): id is string => Boolean(id))
    ),
  ];
  const postIds = [
    ...new Set(
      notifications.map((n) => n.post_id).filter((id): id is string => Boolean(id))
    ),
  ];

  const [actors, posts] = await Promise.all([
    usersById(db, actorIds),
    new PostRepository(db).listByIds(postIds),
  ]);
  const postById = new Map(posts.map((post) => [post.id, post]));

  const items: NotificationItem[] = notifications.map((n) => {
    const actor = n.actor_id ? actors.get(n.actor_id) : undefined;
    const post = n.post_id ? postById.get(n.post_id) : undefined;
    return {
      id: n.id,
      type: n.type,
      read: n.read === 1,
      createdAt: n.created_at,
      actorName: actor?.displayName ?? "Someone",
      actorHref: actor ? `/users/${actor.username}` : undefined,
      postTitle: post?.title ?? "a post",
      postHref: post ? `/posts/${post.id}` : undefined,
    };
  });

  return { items, unreadCount: items.filter((item) => !item.read).length };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  await requireCsrf(request);
  await markAllNotificationsRead(db, user.id);
  return redirect("/notifications");
}

const VERBS: Record<NotificationType, string> = {
  comment: "commented on your post",
  reply: "replied to your comment",
  like: "liked your post",
  subscription: "commented on a post you follow",
  post_approved: "Your post was approved and is now live",
  post_rejected: "Your post was rejected during moderation",
  post_removed: "Your post was removed after a report",
  appeal_approved: "Your appeal was approved and your post was restored",
  appeal_rejected: "Your appeal was rejected",
};

/** Moderation notices have no actor — the verb is a complete sentence. */
const SYSTEM_TYPES: ReadonlySet<NotificationType> = new Set([
  "post_approved",
  "post_rejected",
  "post_removed",
  "appeal_approved",
  "appeal_rejected",
]);

function NotificationIcon({ type }: { type: NotificationType }) {
  if (type === "like") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z" />
      </svg>
    );
  }
  if (type === "subscription") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export default function Notifications() {
  const { items, unreadCount } = useLoaderData<typeof loader>();
  const { locale } = useI18n();

  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-5 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-ink">Notifications</h1>
        {unreadCount > 0 && (
          <Form method="post">
            <CsrfField />
            <button type="submit" className="text-sm font-medium text-primary hover:underline">
              Mark all as read
            </button>
          </Form>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong p-12 text-center">
          <p className="text-lg font-semibold text-ink-soft">No notifications yet</p>
          <p className="mt-1 text-sm text-ink-muted">
            When someone comments, replies, or likes your posts, it shows up here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border rounded-lg bg-surface shadow-sm">
          {items.map((item) => (
            <div
              key={item.id}
              className={`flex gap-3 px-4 py-4 sm:px-6 ${item.read ? "" : "bg-primary-soft"}`}
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-ink-muted">
                <NotificationIcon type={item.type} />
              </span>
              <div className="min-w-0 flex-1">
                {SYSTEM_TYPES.has(item.type) ? (
                  <p className="text-sm text-ink">{VERBS[item.type]}</p>
                ) : (
                  <p className="text-sm text-ink">
                    {item.actorHref ? (
                      <Link to={item.actorHref} className="font-semibold hover:underline">
                        {item.actorName}
                      </Link>
                    ) : (
                      <span className="font-semibold">{item.actorName}</span>
                    )}{" "}
                    {VERBS[item.type]}
                  </p>
                )}
                {item.postHref ? (
                  <Link
                    to={item.postHref}
                    className="mt-0.5 block truncate text-sm text-ink-muted hover:text-primary"
                  >
                    {item.postTitle}
                  </Link>
                ) : (
                  <p className="mt-0.5 truncate text-sm text-ink-muted">{item.postTitle}</p>
                )}
                <time className="mt-1 block text-xs text-ink-faint">{timeAgo(item.createdAt, locale)}</time>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
