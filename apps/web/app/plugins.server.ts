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
 *
 * `auth.enabled` is a deployment-level flag: when disabled, the auth plugin is
 * not registered (so no user/session tables are created) and the account
 * system degrades to a pure-anonymous community.
 */
let bootPromise: Promise<void> | null = null;

export function boot(db: D1Database): Promise<void> {
  if (!bootPromise) {
    bootPromise = (async () => {
      // The settings table is a core service and must exist before flags are read.
      await applySchema(db, CORE_SCHEMA);

      const settings = new D1SettingsStore(db);
      const authEnabled = (await readAuthSettings(settings)).enabled;

      const registry = new PluginRegistry({ db, hooks: new EventBus(), settings });
      if (authEnabled) {
        registry.register(authPlugin);
      }
      // Comments owns its own schema and falls back to anonymous authorship, so
      // it stays registered even when the account system is disabled.
      registry.register(commentsPlugin);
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

export async function authSettings(db: D1Database): Promise<AuthSettings> {
  await boot(db);
  return readAuthSettings(new D1SettingsStore(db));
}

export async function currentUser(db: D1Database, request: Request): Promise<PublicUser | null> {
  if (!(await authIsEnabled(db))) return null;
  return readCurrentUser(db, request);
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
  return readCommentSettings(new D1SettingsStore(db));
}
