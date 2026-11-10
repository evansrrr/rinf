import {
  applySchema,
  CORE_SCHEMA,
  D1SettingsStore,
  EventBus,
  PluginRegistry,
} from "@rinf/core";
import {
  authPlugin,
  getAuthSettings as readAuthSettings,
  getCurrentUser as readCurrentUser,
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
  commentsPlugin,
  getCommentSettings as readCommentSettings,
  type CommentSettings,
} from "@rinf/plugin-comments";

/**
 * Boots the plugin runtime: registers bundled plugins and applies their
 * schemas idempotently. Guarded by a module-level promise so concurrent
 * loaders/actions on a cold start only apply the schema once.
 */
let bootPromise: Promise<void> | null = null;

export function boot(db: D1Database): Promise<void> {
  if (!bootPromise) {
    bootPromise = (async () => {
      const registry = new PluginRegistry({
        db,
        hooks: new EventBus(),
        settings: new D1SettingsStore(db),
      });
      registry.register(authPlugin);
      registry.register(commentsPlugin);
      await registry.init();
      await applySchema(db, CORE_SCHEMA + registry.getSchema());
    })();
  }
  return bootPromise;
}

export async function authSettings(db: D1Database): Promise<AuthSettings> {
  await boot(db);
  return readAuthSettings(new D1SettingsStore(db));
}

export async function currentUser(db: D1Database, request: Request): Promise<PublicUser | null> {
  await boot(db);
  return readCurrentUser(db, request);
}

export async function postAuthors(
  db: D1Database,
  posts: Array<{ author_id?: string | null }>
): Promise<Map<string, PublicUser>> {
  await boot(db);
  return readPostAuthors(db, posts);
}

export async function userByUsername(db: D1Database, username: string): Promise<PublicUser | null> {
  await boot(db);
  return readUserByUsername(db, username);
}

export async function userProfile(db: D1Database, username: string): Promise<UserProfile | null> {
  await boot(db);
  return readUserProfile(db, username);
}

export async function accountEmail(db: D1Database, userId: string): Promise<string | null> {
  await boot(db);
  return readUserEmail(db, userId);
}

export async function accountHasPassword(db: D1Database, userId: string): Promise<boolean> {
  await boot(db);
  return readHasPassword(db, userId);
}

export async function usersById(db: D1Database, ids: string[]): Promise<Map<string, PublicUser>> {
  await boot(db);
  return readUsersByIds(db, ids);
}

export async function commentSettings(db: D1Database): Promise<CommentSettings> {
  await boot(db);
  return readCommentSettings(new D1SettingsStore(db));
}
