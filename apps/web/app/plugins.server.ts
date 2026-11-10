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
  type AuthSettings,
  type PublicUser,
} from "@rinf/plugin-auth";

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
