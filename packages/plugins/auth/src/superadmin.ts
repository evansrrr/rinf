import type { D1DatabaseLike } from "@rinf/core";
import { hashPassword } from "./password";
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
