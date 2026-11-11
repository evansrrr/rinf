import { redirect } from "react-router";
import type { PublicUser } from "@rinf/plugin-auth";
import { currentUser, superAdmin, userHasPermission } from "../../plugins.server";

/** Ensures the requester is signed in and is the super admin. */
export async function requireSuperAdmin(db: D1Database, request: Request): Promise<PublicUser> {
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  if (!(await superAdmin(db, user.id))) {
    throw new Response("Forbidden", { status: 403 });
  }
  return user;
}

/** Ensures the requester is the super admin or holds `post:moderate`. */
export async function requireModerator(db: D1Database, request: Request): Promise<PublicUser> {
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  const isAdmin = await superAdmin(db, user.id);
  const canModerate = await userHasPermission(db, user.id, "post:moderate");
  if (!isAdmin && !canModerate) {
    throw new Response("Forbidden", { status: 403 });
  }
  return user;
}
