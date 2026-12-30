import type { D1DatabaseLike, Post } from "@rinf/core";
import { DEFAULT_PERMISSIONS, isDefaultPermission, PERMISSION_LIST } from "./permissions";
import { RoleRepository, type RoleRow, type RoleSummary } from "./repository";

/** Whether a user is the deployer-configured super admin (bypasses RBAC). */
export async function isSuperAdmin(db: D1DatabaseLike, userId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT is_super_admin FROM users WHERE id = ?")
    .bind(userId)
    .first<{ is_super_admin: number }>();
  return Boolean(row?.is_super_admin);
}

export interface ViewerFlags {
  /** Deployer-configured super admin — the only identity with `/admin` access. */
  isAdmin: boolean;
  /** Holds `post:moderate` directly or through a role (super admin included). */
  canModerate: boolean;
}

/**
 * The two privileged flags the shell needs on every page, in a single query.
 *
 * Asking `isSuperAdmin` and `hasPermission("post:moderate")` separately costs
 * three round trips per rendered page; this folds them into one, because the
 * navigation needs both to decide whether to show Moderation and Dashboard. Super
 * admin implies every permission, so `can_moderate` accounts for it.
 */
export async function getViewerFlags(
  db: D1DatabaseLike,
  userId: string
): Promise<ViewerFlags> {
  const row = await db
    .prepare(
      `SELECT u.is_super_admin AS is_admin,
              EXISTS (
                SELECT 1 FROM user_roles ur
                JOIN role_permissions rp ON rp.role_id = ur.role_id
                WHERE ur.user_id = u.id AND rp.permission = 'post:moderate'
              ) AS can_moderate
       FROM users u
       WHERE u.id = ?`
    )
    .bind(userId)
    .first<{ is_admin: number; can_moderate: number }>();

  const isAdmin = Boolean(row?.is_admin);
  return { isAdmin, canModerate: isAdmin || Boolean(row?.can_moderate) };
}

/** All effective permissions for a user: defaults + role-granted (+ all if super admin). */export async function getUserPermissions(
  db: D1DatabaseLike,
  userId: string
): Promise<string[]> {
  const permissions = new Set<string>();

  if (await isSuperAdmin(db, userId)) {
    for (const p of PERMISSION_LIST) permissions.add(p.id);
    return [...permissions];
  }

  for (const p of DEFAULT_PERMISSIONS) permissions.add(p);

  const result = await db
    .prepare(
      `SELECT rp.permission FROM user_roles ur
       JOIN role_permissions rp ON rp.role_id = ur.role_id
       WHERE ur.user_id = ?`
    )
    .bind(userId)
    .all<{ permission: string }>();

  for (const row of result.results) permissions.add(row.permission);
  return [...permissions];
}

/**
 * Whether a signed-in user holds a permission. Super admin passes everything;
 * otherwise default (own-content) permissions are granted and advanced
 * permissions require a role assignment.
 */
export async function hasPermission(
  db: D1DatabaseLike,
  userId: string,
  permission: string
): Promise<boolean> {
  if (await isSuperAdmin(db, userId)) return true;
  if (isDefaultPermission(permission)) return true;

  const row = await db
    .prepare(
      `SELECT 1 FROM user_roles ur
       JOIN role_permissions rp ON rp.role_id = ur.role_id
       WHERE ur.user_id = ? AND rp.permission = ?
       LIMIT 1`
    )
    .bind(userId, permission)
    .first();
  return Boolean(row);
}

export type RoleResult = { ok: true; role: RoleRow } | { ok: false; error: string };

const VALID_PERMISSIONS = new Set(PERMISSION_LIST.map((p) => p.id));

export async function createRole(db: D1DatabaseLike, name: string): Promise<RoleResult> {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 40) {
    return { ok: false, error: "Role name must be between 2 and 40 characters." };
  }
  const repo = new RoleRepository(db);
  if (await repo.findByName(trimmed)) {
    return { ok: false, error: "A role with that name already exists." };
  }
  await repo.create(trimmed);
  const roles = await repo.list();
  const role = roles.find((r) => r.name.toLowerCase() === trimmed.toLowerCase());
  if (!role) return { ok: false, error: "Failed to create role." };
  return { ok: true, role };
}

export async function listRoles(db: D1DatabaseLike): Promise<RoleSummary[]> {
  return new RoleRepository(db).list();
}

export async function getRole(
  db: D1DatabaseLike,
  id: string
): Promise<(RoleSummary & { permissions: string[] }) | null> {
  const repo = new RoleRepository(db);
  const role = await repo.findById(id);
  if (!role) return null;
  const roles = await repo.list();
  const summary = roles.find((r) => r.id === id);
  if (!summary) return null;
  const permissions = await repo.listPermissions(id);
  return { ...summary, permissions };
}

export async function renameRole(
  db: D1DatabaseLike,
  id: string,
  name: string
): Promise<RoleResult> {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 40) {
    return { ok: false, error: "Role name must be between 2 and 40 characters." };
  }
  const repo = new RoleRepository(db);
  const existing = await repo.findByName(trimmed);
  if (existing && existing.id !== id) {
    return { ok: false, error: "A role with that name already exists." };
  }
  await repo.rename(id, trimmed);
  const role = await repo.findById(id);
  if (!role) return { ok: false, error: "Role not found." };
  return { ok: true, role };
}

export async function deleteRole(db: D1DatabaseLike, id: string): Promise<void> {
  await new RoleRepository(db).delete(id);
}

/** Sets a role's permissions, keeping only known catalog permissions. */
export async function setRolePermissions(
  db: D1DatabaseLike,
  roleId: string,
  permissions: string[]
): Promise<void> {
  const valid = permissions.filter((p) => VALID_PERMISSIONS.has(p));
  await new RoleRepository(db).setPermissions(roleId, valid);
}

export async function assignRoleToUser(
  db: D1DatabaseLike,
  userId: string,
  roleId: string
): Promise<void> {
  await new RoleRepository(db).assignUser(userId, roleId);
}

export async function removeRoleFromUser(
  db: D1DatabaseLike,
  userId: string,
  roleId: string
): Promise<void> {
  await new RoleRepository(db).removeUser(userId, roleId);
}

export async function listUserRoleIds(db: D1DatabaseLike, userId: string): Promise<string[]> {
  return new RoleRepository(db).listUserRoleIds(userId);
}

/** Role-id lists for many users in one query (used by the admin user directory). */
export async function listUserRoleIdsForUsers(
  db: D1DatabaseLike,
  userIds: string[]
): Promise<Map<string, string[]>> {
  return new RoleRepository(db).listUserRoleIdsForUsers(userIds);
}

export async function listRoleMemberIds(db: D1DatabaseLike, roleId: string): Promise<string[]> {
  return new RoleRepository(db).listMemberIds(roleId);
}

// ---- Moderation (pre-publication review) ----

export async function listPendingPosts(db: D1DatabaseLike): Promise<Post[]> {
  const result = await db
    .prepare("SELECT * FROM posts WHERE status = 'pending' ORDER BY created_at ASC")
    .all<Post>();
  return result.results;
}

/** Cheap queue-length lookup used by the admin dashboard. */
export async function countPendingPosts(db: D1DatabaseLike): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM posts WHERE status = 'pending'")
    .first<{ n: number }>();
  return row?.n ?? 0;
}

interface D1RunResult {
  meta?: { changes?: number };
}

function changed(result: unknown): boolean {
  const changes = (result as D1RunResult | null)?.meta?.changes;
  return typeof changes === "number" ? changes > 0 : true;
}

export async function approvePost(db: D1DatabaseLike, id: string): Promise<boolean> {
  const result = await db
    .prepare(
      "UPDATE posts SET status = 'published', updated_at = ? WHERE id = ? AND status = 'pending'"
    )
    .bind(Date.now(), id)
    .run();
  return changed(result);
}

export async function rejectPost(db: D1DatabaseLike, id: string): Promise<boolean> {
  const result = await db
    .prepare(
      "UPDATE posts SET status = 'hidden', updated_at = ? WHERE id = ? AND status = 'pending'"
    )
    .bind(Date.now(), id)
    .run();
  return changed(result);
}

// ---- Reports ----

export type ReportTargetType = "post" | "comment";
export type ReportStatus = "pending" | "resolved" | "dismissed";

export interface Report {
  id: string;
  target_type: ReportTargetType;
  target_id: string;
  reporter_id: string | null;
  reason: string;
  status: ReportStatus;
  created_at: number;
}

export interface NewReport {
  targetType: ReportTargetType;
  targetId: string;
  reporterId: string | null;
  reason: string;
}

export async function createReport(db: D1DatabaseLike, input: NewReport): Promise<Report> {
  const report: Report = {
    id: crypto.randomUUID(),
    target_type: input.targetType,
    target_id: input.targetId,
    reporter_id: input.reporterId,
    reason: input.reason,
    status: "pending",
    created_at: Date.now(),
  };
  await db
    .prepare(
      "INSERT INTO reports (id, target_type, target_id, reporter_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(
      report.id,
      report.target_type,
      report.target_id,
      report.reporter_id,
      report.reason,
      report.status,
      report.created_at
    )
    .run();
  return report;
}

export async function listPendingReports(db: D1DatabaseLike): Promise<Report[]> {
  const result = await db
    .prepare("SELECT * FROM reports WHERE status = 'pending' ORDER BY created_at ASC")
    .all<Report>();
  return result.results;
}

export async function getReport(db: D1DatabaseLike, id: string): Promise<Report | null> {
  return db.prepare("SELECT * FROM reports WHERE id = ?").bind(id).first<Report>();
}

export async function resolveReport(db: D1DatabaseLike, id: string): Promise<boolean> {
  const result = await db
    .prepare("UPDATE reports SET status = 'resolved' WHERE id = ? AND status = 'pending'")
    .bind(id)
    .run();
  return changed(result);
}

export async function dismissReport(db: D1DatabaseLike, id: string): Promise<boolean> {
  const result = await db
    .prepare("UPDATE reports SET status = 'dismissed' WHERE id = ? AND status = 'pending'")
    .bind(id)
    .run();
  return changed(result);
}

// ---- Appeals (content-owner appeals of a moderation removal) ----

export type AppealTargetType = "post" | "comment";
export type AppealStatus = "pending" | "resolved" | "rejected";

export interface Appeal {
  id: string;
  target_type: AppealTargetType;
  target_id: string;
  user_id: string;
  reason: string;
  status: AppealStatus;
  created_at: number;
}

export interface NewAppeal {
  targetType: AppealTargetType;
  targetId: string;
  userId: string;
  reason: string;
}

export async function createAppeal(db: D1DatabaseLike, input: NewAppeal): Promise<Appeal> {
  const appeal: Appeal = {
    id: crypto.randomUUID(),
    target_type: input.targetType,
    target_id: input.targetId,
    user_id: input.userId,
    reason: input.reason,
    status: "pending",
    created_at: Date.now(),
  };
  await db
    .prepare(
      "INSERT INTO appeals (id, target_type, target_id, user_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(
      appeal.id,
      appeal.target_type,
      appeal.target_id,
      appeal.user_id,
      appeal.reason,
      appeal.status,
      appeal.created_at
    )
    .run();
  return appeal;
}

export async function listPendingAppeals(db: D1DatabaseLike): Promise<Appeal[]> {
  const result = await db
    .prepare("SELECT * FROM appeals WHERE status = 'pending' ORDER BY created_at ASC")
    .all<Appeal>();
  return result.results;
}

export async function getAppeal(db: D1DatabaseLike, id: string): Promise<Appeal | null> {
  return db.prepare("SELECT * FROM appeals WHERE id = ?").bind(id).first<Appeal>();
}

export async function resolveAppeal(db: D1DatabaseLike, id: string): Promise<boolean> {
  const result = await db
    .prepare("UPDATE appeals SET status = 'resolved' WHERE id = ? AND status = 'pending'")
    .bind(id)
    .run();
  return changed(result);
}

export async function rejectAppeal(db: D1DatabaseLike, id: string): Promise<boolean> {
  const result = await db
    .prepare("UPDATE appeals SET status = 'rejected' WHERE id = ? AND status = 'pending'")
    .bind(id)
    .run();
  return changed(result);
}
