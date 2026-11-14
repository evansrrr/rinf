import {
  applySchema,
  CORE_SCHEMA,
  D1SettingsStore,
  ModuleRegistry,
} from "@rinf/core";
import {
  authModule,
  getAuthSettings as readAuthSettings,
  getCurrentUser as readCurrentUser,
  getPostAuthors as readPostAuthors,
  getUserByUsername as readUserByUsername,
  getUserEmail as readUserEmail,
  getUserProfile as readUserProfile,
  getUsersByIds as readUsersByIds,
  hasPassword as readHasPassword,
  UserRepository,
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
import {
  adminModule,
  approvePost,
  assignRoleToUser,
  createAppeal,
  createRole,
  createReport,
  deleteRole,
  dismissReport,
  getModerationSettings as readModerationSettings,
  getRole,
  getUserPermissions as readUserPermissions,
  getViewerFlags as readViewerFlags,
  hasPermission as readHasPermission,
  isSuperAdmin as readIsSuperAdmin,
  listPendingAppeals,
  listPendingPosts,
  listPendingReports,
  listRoleMemberIds,
  listRoles,
  listUserRoleIds,
  rejectAppeal,
  rejectPost,
  removeRoleFromUser,
  renameRole,
  resolveAppeal,
  resolveReport,
  setRolePermissions,
  type ModerationSettings,
  type ViewerFlags,
  type NewAppeal,
  type NewReport,
} from "@rinf/plugin-admin";

/**
 * Module assembly: applies the core schema, then the schema of every module that
 * is enabled for this deployment, in registration order. Guarded by a module-level
 * promise so concurrent loaders/actions on a cold start only apply it once.
 *
 * The file keeps its historical name (`plugins.server`) because every route
 * imports from it; the directory names (`packages/plugins/*`) are kept for the
 * same reason. These are modules in a modular monolith — see docs/PLAN.md §4.
 *
 * `auth.enabled` is a deployment-level flag: when disabled, the auth module is
 * not registered (so no user/session tables are created) and the account system
 * degrades to a pure-anonymous community. The admin module depends on auth's
 * `users` table, so it is only registered alongside auth.
 */
let bootPromise: Promise<void> | null = null;

export function boot(db: D1Database): Promise<void> {
  if (!bootPromise) {
    bootPromise = (async () => {
      // The settings table is a core service and must exist before flags are read.
      await applySchema(db, CORE_SCHEMA);

      const settings = new D1SettingsStore(db);
      const authEnabled = (await readAuthSettings(settings)).enabled;

      const registry = new ModuleRegistry(db);
      if (authEnabled) {
        registry.register(authModule);
        registry.register(adminModule);
        // OAuth owns oauth_accounts (references users), so it is registered only
        // alongside auth.
        registry.register(oauthModule);
        // Engagement (likes/bookmarks/subscriptions) needs a signed-in user for
        // every relation, so it is registered only alongside auth.
        registry.register(engagementModule);
        // Notifications reference a recipient user, so likewise auth-only.
        registry.register(notificationsModule);
      }
      // Comments owns its own schema and falls back to anonymous authorship, so
      // it stays registered even when the account system is disabled.
      registry.register(commentsModule);
      await registry.init();
      await applySchema(db, registry.getSchema());
    })();
  }
  return bootPromise;
}

async function authIsEnabled(db: D1Database): Promise<boolean> {
  await boot(db);
  return (await readAuthSettings(new D1SettingsStore(db))).enabled;
}

/**
 * Resolves the signed-in user for a request.
 *
 * React Router runs the root loader and every nested loader in parallel with
 * the *same* `Request` instance, and each of them needs the current user —
 * naively that costs two session/user queries per loader (the root layout, the
 * page, sometimes an action). Memoizing on the `Request` collapses them into a
 * single lookup per request. The map is a `WeakMap`, so entries disappear with
 * the request and nothing leaks across requests or isolates.
 */
const userPerRequest = new WeakMap<Request, Promise<PublicUser | null>>();

export async function currentUser(db: D1Database, request: Request): Promise<PublicUser | null> {
  const cached = userPerRequest.get(request);
  if (cached) return cached;

  const pending = (async () => {
    if (!(await authIsEnabled(db))) return null;
    return readCurrentUser(db, request);
  })();

  userPerRequest.set(request, pending);
  return pending;
}

export async function authSettings(db: D1Database): Promise<AuthSettings> {
  await boot(db);
  return readAuthSettings(new D1SettingsStore(db));
}

export async function postAuthors(
  db: D1Database,
  posts: Array<{ author_id?: string | null }>
): Promise<Map<string, PublicUser>> {
  if (!(await authIsEnabled(db))) return new Map();
  return readPostAuthors(db, posts);
}

export async function userByUsername(db: D1Database, username: string): Promise<PublicUser | null> {
  if (!(await authIsEnabled(db))) return null;
  return readUserByUsername(db, username);
}

export async function userProfile(db: D1Database, username: string): Promise<UserProfile | null> {
  if (!(await authIsEnabled(db))) return null;
  return readUserProfile(db, username);
}

export async function accountEmail(db: D1Database, userId: string): Promise<string | null> {
  if (!(await authIsEnabled(db))) return null;
  return readUserEmail(db, userId);
}

export async function accountHasPassword(db: D1Database, userId: string): Promise<boolean> {
  if (!(await authIsEnabled(db))) return false;
  return readHasPassword(db, userId);
}

export async function usersById(db: D1Database, ids: string[]): Promise<Map<string, PublicUser>> {
  if (!(await authIsEnabled(db))) return new Map();
  return readUsersByIds(db, ids);
}

export async function commentSettings(db: D1Database): Promise<CommentSettings> {
  await boot(db);
  const settings = readCommentSettings(new D1SettingsStore(db));
  // When the account system is disabled there is no way to sign in, so
  // anonymous comments must be allowed for commenting to be usable at all.
  // (The comments plugin itself "falls back to anonymous authorship" precisely
  // to support the auth-less build.)
  if (!(await authIsEnabled(db))) {
    return { ...settings, allowAnonymous: true };
  }
  return settings;
}

export async function markdownSettings(db: D1Database): Promise<MarkdownSettings> {
  await boot(db);
  return readMarkdownSettings(new D1SettingsStore(db));
}

export type ThemeMode = "light" | "dark" | "system";

/**
 * Site-wide theme. Deployer/admin controlled via the `theme.mode` setting;
 * `system` (default) follows the visitor's OS preference. This is not a
 * per-user preference, so no auth is required to read it.
 */
export async function themeMode(db: D1Database): Promise<ThemeMode> {
  await boot(db);
  const value = await new D1SettingsStore(db).get("theme.mode");
  return value === "light" || value === "dark" ? value : "system";
}

export async function oauthSettings(db: D1Database): Promise<OAuthSettings> {
  await boot(db);
  return readOAuthSettings(new D1SettingsStore(db));
}

// ---- admin / RBAC ----

export async function superAdmin(db: D1Database, userId: string): Promise<boolean> {
  await boot(db);
  return readIsSuperAdmin(db, userId);
}

export async function userHasPermission(
  db: D1Database,
  userId: string,
  permission: string
): Promise<boolean> {
  await boot(db);
  return readHasPermission(db, userId, permission);
}

/**
 * Whether the signed-in user may enter /admin and /moderation. One query for both
 * flags, because the shell renders its navigation on every page.
 */
export async function viewerFlags(db: D1Database, userId: string): Promise<ViewerFlags> {
  await boot(db);
  return readViewerFlags(db, userId);
}

export async function userPermissions(db: D1Database, userId: string): Promise<string[]> {
  await boot(db);
  return readUserPermissions(db, userId);
}

export async function moderationSettings(db: D1Database): Promise<ModerationSettings> {
  await boot(db);
  return readModerationSettings(new D1SettingsStore(db));
}

export async function setSetting(db: D1Database, key: string, value: string): Promise<void> {
  await boot(db);
  await new D1SettingsStore(db).set(key, value);
}

// ---- roles ----

export async function adminListRoles(db: D1Database) {
  await boot(db);
  return listRoles(db);
}

export async function adminGetRole(db: D1Database, id: string) {
  await boot(db);
  return getRole(db, id);
}

export async function adminCreateRole(db: D1Database, name: string) {
  await boot(db);
  return createRole(db, name);
}

export async function adminRenameRole(db: D1Database, id: string, name: string) {
  await boot(db);
  return renameRole(db, id, name);
}

export async function adminDeleteRole(db: D1Database, id: string) {
  await boot(db);
  return deleteRole(db, id);
}

export async function adminSetRolePermissions(db: D1Database, id: string, permissions: string[]) {
  await boot(db);
  return setRolePermissions(db, id, permissions);
}

export async function adminAssignRole(db: D1Database, userId: string, roleId: string) {
  await boot(db);
  return assignRoleToUser(db, userId, roleId);
}

export async function adminRemoveRole(db: D1Database, userId: string, roleId: string) {
  await boot(db);
  return removeRoleFromUser(db, userId, roleId);
}

export async function adminUserRoleIds(db: D1Database, userId: string) {
  await boot(db);
  return listUserRoleIds(db, userId);
}

export async function adminRoleMemberIds(db: D1Database, roleId: string) {
  await boot(db);
  return listRoleMemberIds(db, roleId);
}

export async function adminListUsers(db: D1Database, query?: string) {
  await boot(db);
  return new UserRepository(db).list(200, 0, query);
}

// ---- moderation ----

export async function adminPendingPosts(db: D1Database) {
  await boot(db);
  return listPendingPosts(db);
}

export async function adminApprovePost(db: D1Database, id: string) {
  await boot(db);
  return approvePost(db, id);
}

export async function adminRejectPost(db: D1Database, id: string) {
  await boot(db);
  return rejectPost(db, id);
}

// ---- reports ----

export async function adminCreateReport(db: D1Database, input: NewReport) {
  await boot(db);
  return createReport(db, input);
}

export async function adminPendingReports(db: D1Database) {
  await boot(db);
  return listPendingReports(db);
}

export async function adminResolveReport(db: D1Database, id: string) {
  await boot(db);
  return resolveReport(db, id);
}

export async function adminDismissReport(db: D1Database, id: string) {
  await boot(db);
  return dismissReport(db, id);
}

// ---- appeals ----

export async function adminCreateAppeal(db: D1Database, input: NewAppeal) {
  await boot(db);
  return createAppeal(db, input);
}

export async function adminPendingAppeals(db: D1Database) {
  await boot(db);
  return listPendingAppeals(db);
}

export async function adminResolveAppeal(db: D1Database, id: string) {
  await boot(db);
  return resolveAppeal(db, id);
}

export async function adminRejectAppeal(db: D1Database, id: string) {
  await boot(db);
  return rejectAppeal(db, id);
}

// ---- engagement (likes / bookmarks / subscriptions) ----

/**
 * Aggregated engagement for a batch of posts from a viewer's perspective.
 * `likeCount` is always populated; the three booleans are false when the
 * viewer is signed out or auth is disabled (the tables don't exist then).
 */
export async function engagementForPosts(
  db: D1Database,
  postIds: string[],
  userId: string | null
): Promise<Map<string, PostEngagement>> {
  await boot(db);

  const empty = new Map<string, PostEngagement>();
  for (const id of postIds) {
    empty.set(id, { likeCount: 0, liked: false, bookmarked: false, subscribed: false });
  }
  if (!(await authIsEnabled(db))) return empty;

  const repo = new EngagementRepository(db);
  const [likes, liked, bookmarked, subscribed] = await Promise.all([
    repo.likeCounts(postIds),
    userId ? repo.likedPostIds(userId, postIds) : Promise.resolve(new Set<string>()),
    userId ? repo.bookmarkedPostIds(userId, postIds) : Promise.resolve(new Set<string>()),
    userId ? repo.subscribedPostIds(userId, postIds) : Promise.resolve(new Set<string>()),
  ]);

  const map = new Map<string, PostEngagement>();
  for (const id of postIds) {
    map.set(id, {
      likeCount: likes.get(id) ?? 0,
      liked: liked.has(id),
      bookmarked: bookmarked.has(id),
      subscribed: subscribed.has(id),
    });
  }
  return map;
}

export async function toggleLike(db: D1Database, postId: string, userId: string): Promise<boolean> {
  await boot(db);
  return new EngagementRepository(db).toggleLike(postId, userId);
}

export async function toggleBookmark(
  db: D1Database,
  postId: string,
  userId: string
): Promise<boolean> {
  await boot(db);
  return new EngagementRepository(db).toggleBookmark(postId, userId);
}

export async function toggleSubscription(
  db: D1Database,
  postId: string,
  userId: string
): Promise<boolean> {
  await boot(db);
  return new EngagementRepository(db).toggleSubscription(postId, userId);
}

/**
 * Public per-post like + comment counts for feed/search/user listings. Returned
 * as plain objects (not Maps) so React Router's loader serialization preserves
 * them; missing entries mean "no interaction yet" and are left undefined.
 */
export async function postStats(
  db: D1Database,
  postIds: string[]
): Promise<{ likeCounts: Record<string, number>; commentCounts: Record<string, number> }> {
  await boot(db);
  const [likeCounts, commentCounts] = await Promise.all([
    authIsEnabled(db).then((enabled) =>
      enabled ? new EngagementRepository(db).likeCounts(postIds) : Promise.resolve(new Map())
    ),
    new CommentRepository(db).getCommentCounts(postIds),
  ]);
  return {
    likeCounts: Object.fromEntries(likeCounts),
    commentCounts: Object.fromEntries(commentCounts),
  };
}

// ---- notifications ----

/**
 * Fans out notifications after a comment is created. Recipients are deduped
 * and the actor is never notified about their own action: the post author gets
 * a "comment", a parent comment's author gets a "reply", and the post's
 * subscribers get a "subscription" ping.
 */
export async function notifyCommentCreated(
  db: D1Database,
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
      pending.push({
        userId: parent.author_id,
        actorId,
        type: "reply",
        postId,
        commentId,
      });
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

  // One batched insert for the whole fan-out instead of one per recipient.
  await new NotificationRepository(db).createMany(pending);
}

/** Notifies the post author when someone likes their post (own likes excluded). */
export async function notifyLikeCreated(
  db: D1Database,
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

/** Notifies the author when a moderator approves or rejects their post. */
export async function notifyModerationDecision(
  db: D1Database,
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

/** Notifies the author when their post is removed after a report. */
export async function notifyPostRemoved(
  db: D1Database,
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

/** Notifies the author of an appeal outcome (approved → restored, rejected → upheld). */
export async function notifyAppealDecision(
  db: D1Database,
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

export async function listNotifications(db: D1Database, userId: string) {
  await boot(db);
  return new NotificationRepository(db).listByUser(userId);
}

export async function unreadNotificationCount(db: D1Database, userId: string): Promise<number> {
  await boot(db);
  return new NotificationRepository(db).countUnread(userId);
}

export async function markAllNotificationsRead(db: D1Database, userId: string): Promise<void> {
  await boot(db);
  await new NotificationRepository(db).markAllRead(userId);
}
