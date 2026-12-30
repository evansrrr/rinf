import type { D1DatabaseLike } from "@rinf/core";
import { getViewerFlags, getUserPermissions } from "@rinf/plugin-admin";
import { getCurrentUser, type PublicUser } from "@rinf/plugin-auth";
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../env";
import { publicOrigin } from "../lib/origins";
import { authIsEnabled, boot } from "../services";

/**
 * Per-request application context: boots the schema once per database, resolves
 * the signed-in user (if accounts are enabled), and loads the effective
 * permission set once so every handler and serializer can reuse it without
 * extra queries.
 */
export const contextMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("db", c.env.DB as unknown as D1DatabaseLike);
  c.set("publicOrigin", publicOrigin(c.env, c.req.raw));

  // The OpenAPI document is static and must be servable without a database.
  if (c.req.path.endsWith("/openapi.json")) {
    c.set("authEnabled", false);
    c.set("user", null);
    c.set("permissions", []);
    c.set("isSuperAdmin", false);
    c.set("canModerate", false);
    await next();
    return;
  }

  const db = c.get("db");
  await boot(db);
  const authEnabled = await authIsEnabled(db);

  let user: PublicUser | null = null;
  let permissions: string[] = [];
  let isSuperAdmin = false;
  let canModerate = false;

  if (authEnabled) {
    user = await getCurrentUser(db, c.req.raw);
    if (user) {
      permissions = await getUserPermissions(db, user.id);
      const flags = await getViewerFlags(db, user.id);
      isSuperAdmin = flags.isAdmin;
      canModerate = flags.canModerate;
    }
  }

  c.set("authEnabled", authEnabled);
  c.set("user", user);
  c.set("permissions", permissions);
  c.set("isSuperAdmin", isSuperAdmin);
  c.set("canModerate", canModerate);
  await next();
};
