import type { Context } from "hono";
import type { AppEnv } from "./env";
import { ApiError, forbidden, unauthorized } from "./errors";

export type ApiContext = Context<AppEnv>;

/**
 * Requires accounts to be enabled and a signed-in user. A deployment with
 * `auth.enabled = false` cannot sign anyone in, so protected endpoints report
 * `feature_disabled` instead of a misleading `unauthorized`.
 */
export function requireUser(c: ApiContext) {
  if (!c.get("authEnabled")) {
    throw new ApiError(403, "feature_disabled", "Accounts are disabled for this deployment.");
  }
  const user = c.get("user");
  if (!user) throw unauthorized();
  return user;
}

export function requireAuthEnabled(c: ApiContext): void {
  if (!c.get("authEnabled")) {
    throw new ApiError(403, "feature_disabled", "Accounts are disabled for this deployment.");
  }
}

export function requireSuperAdmin(c: ApiContext) {
  const user = requireUser(c);
  if (!c.get("isSuperAdmin")) throw forbidden("Super admin access required.");
  return user;
}

export function requireModerator(c: ApiContext) {
  const user = requireUser(c);
  if (!c.get("canModerate")) throw forbidden("Moderator access required.");
  return user;
}
