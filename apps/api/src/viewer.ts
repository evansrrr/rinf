import type { D1DatabaseLike } from "@rinf/core";
import { getViewerFlags, getUserPermissions } from "@rinf/plugin-admin";
import type { PublicUser } from "@rinf/plugin-auth";
import { serializeUserSummary } from "./serializers";

/** Builds the public `Viewer` payload for a user (or anonymous when null). */
export async function buildViewer(db: D1DatabaseLike, user: PublicUser | null, origin: string) {
  if (!user) {
    return {
      user: null,
      permissions: [] as string[],
      isSuperAdmin: false,
      canModerate: false,
    };
  }
  const [permissions, flags] = await Promise.all([
    getUserPermissions(db, user.id),
    getViewerFlags(db, user.id),
  ]);
  return {
    user: serializeUserSummary(user, origin),
    permissions,
    isSuperAdmin: flags.isAdmin,
    canModerate: flags.canModerate,
  };
}
