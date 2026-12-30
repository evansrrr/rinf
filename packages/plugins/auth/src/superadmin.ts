import type { D1DatabaseLike } from "@rinf/core";
import { hashPassword, verifyPassword } from "./password";
import { UserRepository, type UserRow } from "./repository";

/**
 * Ensures the super admin account exists and is marked `is_super_admin`, using
 * the credentials supplied by the deployer (environment variables, never
 * stored in the DB in plaintext). Called during login when the submitted
 * credentials match the configured super-admin username and password; the
 * password hash is kept in sync so the account also works through the normal
 * login path.
 */
export async function ensureSuperAdmin(
  db: D1DatabaseLike,
  username: string,
  password: string
): Promise<UserRow> {
  const users = new UserRepository(db);
  const existing = await users.findByUsername(username);
  const passwordHash = await hashPassword(password);

  if (existing) {
    await users.setSuperAdmin(existing.id, passwordHash);
    return { ...existing, is_super_admin: 1, password_hash: passwordHash };
  }

  return users.create({ username, passwordHash, isSuperAdmin: true });
}

/**
 * Keeps the super admin in line with the deployer's environment.
 *
 * The account is bootstrapped from `RINF_ADMIN_USERNAME`/`RINF_ADMIN_PASSWORD`,
 * but the DB row keeps `is_super_admin = 1` forever — so deleting the Worker
 * secret (rotating the credential away, or retiring the account) would otherwise
 * leave an unrevocable admin behind. Called on every sign-in attempt:
 *
 * - env credentials absent → demote every super admin;
 * - env credentials present → demote any super admin whose username differs.
 *
 * Demoted accounts also lose their sessions, so an already-issued cookie cannot
 * keep admin access after the deployer has revoked the secret.
 *
 * Returns the number of accounts demoted (0 on the common path, which costs one
 * indexed lookup over the handful of super-admin rows).
 */
export async function reconcileSuperAdmin(
  db: D1DatabaseLike,
  configuredUsername: string | null
): Promise<number> {
  const keep = configuredUsername?.trim();

  const stale = keep
    ? await db
        .prepare("SELECT id FROM users WHERE is_super_admin = 1 AND lower(username) <> lower(?)")
        .bind(keep)
        .all<{ id: string }>()
    : await db.prepare("SELECT id FROM users WHERE is_super_admin = 1").all<{ id: string }>();

  const ids = stale.results.map((row) => row.id);
  if (ids.length === 0) return 0;

  const placeholders = ids.map(() => "?").join(", ");
  const statements = [
    db
      .prepare(`UPDATE users SET is_super_admin = 0, updated_at = ? WHERE id IN (${placeholders})`)
      .bind(Date.now(), ...ids),
    db.prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`).bind(...ids),
  ];

  if (db.batch) {
    await db.batch(statements);
  } else {
    for (const statement of statements) await statement.run();
  }

  return ids.length;
}

/**
 * Synchronizes the deployer-managed super-admin password with the database and
 * revokes existing sessions when the environment secret has changed. Called on
 * sign-in attempts for the configured admin username so rotating
 * `RINF_ADMIN_PASSWORD` invalidates both the old password hash and old cookies.
 * Returns true when the stored row was updated.
 */
export async function syncSuperAdminCredential(
  db: D1DatabaseLike,
  configuredUsername: string,
  configuredPassword: string
): Promise<boolean> {
  const username = configuredUsername.trim();
  if (!username || !configuredPassword) return false;
  const existing = await new UserRepository(db).findByUsername(username);
  if (!existing) return false;

  const matches =
    Boolean(existing.password_hash) &&
    (await verifyPassword(configuredPassword, existing.password_hash ?? ""));
  if (matches && existing.is_super_admin) return false;

  const passwordHash = await hashPassword(configuredPassword);
  const statements = [
    db
      .prepare(
        "UPDATE users SET is_super_admin = 1, password_hash = ?, updated_at = ? WHERE id = ?"
      )
      .bind(passwordHash, Date.now(), existing.id),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(existing.id),
  ];
  if (db.batch) {
    await db.batch(statements);
  } else {
    for (const statement of statements) await statement.run();
  }
  return true;
}
