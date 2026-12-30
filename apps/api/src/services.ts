import {
  applySchema,
  CORE_SCHEMA,
  D1SettingsStore,
  ModuleRegistry,
  type D1DatabaseLike,
} from "@rinf/core";
import {
  adminModule,
  getModerationSettings as readModerationSettings,
  type ModerationSettings,
} from "@rinf/plugin-admin";
import {
  analyticsModule,
  getAnalyticsSettings as readAnalyticsSettings,
  type AnalyticsSettings,
} from "@rinf/plugin-analytics";
import {
  authModule,
  getAuthSettings as readAuthSettings,
  getPostAuthors as readPostAuthors,
  getUserByUsername as readUserByUsername,
  getUserEmail as readUserEmail,
  getUserProfile as readUserProfile,
  getUsersByIds as readUsersByIds,
  hasPassword as readHasPassword,
  type AuthSettings,
  type PublicUser,
  type UserProfile,
} from "@rinf/plugin-auth";
import {
  CommentRepository,
  commentsModule,
  getCommentSettings as readCommentSettings,
  type CommentSettings,
} from "@rinf/plugin-comments";
import {
  engagementModule,
  EngagementRepository,
  type PostEngagement,
} from "@rinf/plugin-engagement";
import {
  NotificationRepository,
  notificationsModule,
  type NewNotification,
  type Notification,
} from "@rinf/plugin-notifications";
import {
  getMarkdownSettings as readMarkdownSettings,
  type MarkdownSettings,
} from "@rinf/plugin-markdown";
import {
  getOAuthSettings as readOAuthSettings,
  oauthModule,
  type OAuthSettings,
} from "@rinf/plugin-oauth";

/**
 * Schema boot is memoized per database (not per isolate) so tests that create
 * a fresh in-memory database for each case each get their own schema applied,
 * while a production isolate applies it once per cold start.
 */
const bootByDb = new WeakMap<D1DatabaseLike, Promise<void>>();

export function boot(db: D1DatabaseLike): Promise<void> {
  const existing = bootByDb.get(db);
  if (existing) return existing;

  const pending = (async () => {
    // The settings table is a core service and must exist before flags are read.
    await applySchema(db, CORE_SCHEMA);

    const settings = new D1SettingsStore(db);
    const authEnabled = (await readAuthSettings(settings)).enabled;

    const registry = new ModuleRegistry(db);
    if (authEnabled) {
      registry.register(authModule);
      registry.register(adminModule);
      registry.register(oauthModule);
      registry.register(engagementModule);
      registry.register(notificationsModule);
    }
    // Comments owns its schema and falls back to anonymous authorship, so it
    // stays registered even when the account system is disabled.
    registry.register(commentsModule);
    // Analytics aggregates do not reference users, so the module is always
    // installed and gated at runtime by `analytics.enabled`.
    registry.register(analyticsModule);
    await registry.init();
    await applySchema(db, registry.getSchema());
  })();

  bootByDb.set(db, pending);
  pending.catch(() => {
    // A failed boot must not poison the database permanently.
    bootByDb.delete(db);
  });
  return pending;
}

export async function authIsEnabled(db: D1DatabaseLike): Promise<boolean> {
  await boot(db);
  return (await readAuthSettings(new D1SettingsStore(db))).enabled;
}

export async function authSettings(db: D1DatabaseLike): Promise<AuthSettings> {
  await boot(db);
  return readAuthSettings(new D1SettingsStore(db));
}

export async function commentSettings(db: D1DatabaseLike): Promise<CommentSettings> {
  await boot(db);
  const settings = readCommentSettings(new D1SettingsStore(db));
  // Without accounts nobody can sign in, so anonymous comments must be allowed
  // for commenting to function at all.
  if (!(await authIsEnabled(db))) return { ...settings, allowAnonymous: true };
  return settings;
}

/**
 * The stored `comments.allow_anonymous` value, without the auth-disabled
 * override. Admin settings must show (and round-trip) the configured value.
 */
export async function storedCommentSettings(db: D1DatabaseLike): Promise<CommentSettings> {
  await boot(db);
  return readCommentSettings(new D1SettingsStore(db));
}

export async function markdownSettings(db: D1DatabaseLike): Promise<MarkdownSettings> {
  await boot(db);
  return readMarkdownSettings(new D1SettingsStore(db));
}

export async function moderationSettings(db: D1DatabaseLike): Promise<ModerationSettings> {
  await boot(db);
  return readModerationSettings(new D1SettingsStore(db));
}

export async function oauthSettings(db: D1DatabaseLike): Promise<OAuthSettings> {
  await boot(db);
  return readOAuthSettings(new D1SettingsStore(db));
}

export async function analyticsSettings(db: D1DatabaseLike): Promise<AnalyticsSettings> {
  await boot(db);
  return readAnalyticsSettings(new D1SettingsStore(db));
}

export async function setSetting(db: D1DatabaseLike, key: string, value: string): Promise<void> {
  await boot(db);
  await new D1SettingsStore(db).set(key, value);
}

export async function postAuthors(
  db: D1DatabaseLike,
  posts: Array<{ author_id?: string | null }>
): Promise<Map<string, PublicUser>> {
  if (!(await authIsEnabled(db))) return new Map();
  return readPostAuthors(db, posts);
}

export async function userByUsername(
  db: D1DatabaseLike,
  username: string
): Promise<PublicUser | null> {
  if (!(await authIsEnabled(db))) return null;
  return readUserByUsername(db, username);
}

export async function userProfile(
  db: D1DatabaseLike,
  username: string
): Promise<UserProfile | null> {
  if (!(await authIsEnabled(db))) return null;
  return readUserProfile(db, username);
}

export async function accountEmail(db: D1DatabaseLike, userId: string): Promise<string | null> {
  if (!(await authIsEnabled(db))) return null;
  return readUserEmail(db, userId);
}

export async function accountHasPassword(db: D1DatabaseLike, userId: string): Promise<boolean> {
  if (!(await authIsEnabled(db))) return false;
  return readHasPassword(db, userId);
}

export async function usersById(
  db: D1DatabaseLike,
  ids: string[]
): Promise<Map<string, PublicUser>> {
  if (!(await authIsEnabled(db))) return new Map();
  return readUsersByIds(db, ids);
}

export async function engagementForPosts(
  db: D1DatabaseLike,
  postIds: string[],
  userId: string | null
): Promise<Map<string, PostEngagement>> {
  await boot(db);
  const result = new Map<string, PostEngagement>();
  for (const id of postIds) {
    result.set(id, { likeCount: 0, liked: false, bookmarked: false, subscribed: false });
  }
  if (postIds.length === 0 || !(await authIsEnabled(db))) return result;

  const repo = new EngagementRepository(db);
  const [likes, liked, bookmarked, subscribed] = await Promise.all([
    repo.likeCounts(postIds),
    userId ? repo.likedPostIds(userId, postIds) : Promise.resolve(new Set<string>()),
    userId ? repo.bookmarkedPostIds(userId, postIds) : Promise.resolve(new Set<string>()),
    userId ? repo.subscribedPostIds(userId, postIds) : Promise.resolve(new Set<string>()),
  ]);

  for (const id of postIds) {
    result.set(id, {
      likeCount: likes.get(id) ?? 0,
      liked: liked.has(id),
      bookmarked: bookmarked.has(id),
      subscribed: subscribed.has(id),
    });
  }
  return result;
}

export async function commentCounts(
  db: D1DatabaseLike,
  postIds: string[]
): Promise<Map<string, number>> {
  await boot(db);
  return new CommentRepository(db).getCommentCounts(postIds);
}

// ---- notifications ----

/**
 * Fans out notifications after a comment is created: post author gets
 * "comment", the parent comment's author gets "reply", and subscribers get
 * "subscription" — deduplicated and never notifying the actor.
 */
export async function notifyCommentCreated(
  db: D1DatabaseLike,
  input: {
    postId: string;
    postAuthorId: string | null;
    commentId: string;
    parentId: string | null;
    actorId: string;
  }
): Promise<void> {
  await boot(db);
  const { postId, postAuthorId, commentId, parentId, actorId } = input;
  const pending: NewNotification[] = [];

  if (postAuthorId && postAuthorId !== actorId) {
    pending.push({ userId: postAuthorId, actorId, type: "comment", postId, commentId });
  }

  if (parentId) {
    const parent = await new CommentRepository(db).findById(parentId);
    if (parent?.author_id && parent.author_id !== actorId && parent.author_id !== postAuthorId) {
      pending.push({ userId: parent.author_id, actorId, type: "reply", postId, commentId });
    }
  }

  const subscribers = await new EngagementRepository(db).listSubscriberIds(postId);
  for (const subscriberId of subscribers) {
    if (subscriberId !== actorId && subscriberId !== postAuthorId) {
      pending.push({
        userId: subscriberId,
        actorId,
        type: "subscription",
        postId,
        commentId,
      });
    }
  }

  await new NotificationRepository(db).createMany(pending);
}

export async function notifyLikeCreated(
  db: D1DatabaseLike,
  input: { postId: string; postAuthorId: string | null; actorId: string }
): Promise<void> {
  const { postId, postAuthorId, actorId } = input;
  if (!postAuthorId || postAuthorId === actorId) return;
  await boot(db);
  await new NotificationRepository(db).create({
    userId: postAuthorId,
    actorId,
    type: "like",
    postId,
  });
}

export async function notifyModerationDecision(
  db: D1DatabaseLike,
  input: { postId: string; postAuthorId: string | null; decision: "approved" | "rejected" }
): Promise<void> {
  const { postId, postAuthorId, decision } = input;
  if (!postAuthorId) return;
  await boot(db);
  await new NotificationRepository(db).create({
    userId: postAuthorId,
    type: decision === "approved" ? "post_approved" : "post_rejected",
    postId,
  });
}

export async function notifyPostRemoved(
  db: D1DatabaseLike,
  input: { postId: string; postAuthorId: string | null }
): Promise<void> {
  const { postId, postAuthorId } = input;
  if (!postAuthorId) return;
  await boot(db);
  await new NotificationRepository(db).create({
    userId: postAuthorId,
    type: "post_removed",
    postId,
  });
}

export async function notifyAppealDecision(
  db: D1DatabaseLike,
  input: { postId: string; postAuthorId: string | null; decision: "approved" | "rejected" }
): Promise<void> {
  const { postId, postAuthorId, decision } = input;
  if (!postAuthorId) return;
  await boot(db);
  await new NotificationRepository(db).create({
    userId: postAuthorId,
    type: decision === "approved" ? "appeal_approved" : "appeal_rejected",
    postId,
  });
}

export async function listNotifications(
  db: D1DatabaseLike,
  userId: string,
  limit: number,
  offset: number
): Promise<Notification[]> {
  await boot(db);
  return new NotificationRepository(db).listByUser(userId, limit, offset);
}

export async function unreadNotificationCount(
  db: D1DatabaseLike,
  userId: string
): Promise<number> {
  await boot(db);
  return new NotificationRepository(db).countUnread(userId);
}

export async function markAllNotificationsRead(
  db: D1DatabaseLike,
  userId: string
): Promise<void> {
  await boot(db);
  await new NotificationRepository(db).markAllRead(userId);
}
